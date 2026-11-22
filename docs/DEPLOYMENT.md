# Production deployment with Docker

For a host-based deployment using PM2 and system Nginx instead of Docker, follow
[`PM2_DEPLOYMENT.md`](./PM2_DEPLOYMENT.md).

This deployment publishes:

- Storefront: `https://sijdasupershop.com`
- Admin panel: `https://admin.sijdasupershop.com`
- API: `https://api.sijdasupershop.com/api/v1`

Nginx is the only public container. It terminates TLS and routes traffic to the private storefront, admin, and API containers. MongoDB is provided by Atlas and is not installed on the VPS; no separate queue or cache service is required.

## 1. Prepare MongoDB Atlas

Create an Atlas project and cluster, then:

1. Create separate database users for production and development. Give the production user only the access this application's database needs.
2. In Atlas Network Access, allow the VPS public IP. Add a developer IP separately when local access is required; do not leave `0.0.0.0/0` enabled.
3. Copy the `mongodb+srv://` driver connection string, URL-encode special characters in the username/password, select the `supershop` database, and retain `retryWrites=true&w=majority`.
4. Enable Atlas scheduled backups and test a restore before accepting live orders.

Transactions require an Atlas replica set; Atlas clusters provide this automatically. Do not add `directConnection` or a self-managed `replicaSet` name to the SRV URI.

## 2. Prepare DNS and the server

Create these DNS `A` records, all pointing to the VPS public IPv4 address:

| Name                       | Value       |
| -------------------------- | ----------- |
| `sijdasupershop.com`       | `SERVER_IP` |
| `admin.sijdasupershop.com` | `SERVER_IP` |
| `api.sijdasupershop.com`   | `SERVER_IP` |

Create matching `AAAA` records only if the VPS has working public IPv6. If a DNS proxy such as Cloudflare is used, select DNS-only mode until the first certificate has been issued. Confirm that ports 80 and 443 reach this server before continuing.

Recommended minimum: Ubuntu 22.04/24.04, 4 vCPU, 8 GB RAM, and 80 GB SSD.

```bash
ssh root@SERVER_IP
git clone YOUR_REPOSITORY_URL /opt/supershop
cd /opt/supershop
sudo bash tools/deploy/vps-setup.sh
```

The setup script installs Docker, opens SSH/HTTP/HTTPS in UFW, configures log rotation, and installs the certificate-renewal cron job.

## 3. Create the production environment

```bash
cd /opt/supershop
cp .env.production.example .env.production
chmod 600 .env.production
```

The example already contains the three production URLs. Replace the placeholder `MONGO_URI` with the production Atlas connection string and replace `SSL_EMAIL` with an inbox you monitor. Generate three different secrets:

```bash
openssl rand -base64 32
openssl rand -base64 32
openssl rand -base64 32
```

Put the three results into `MASTER_KEY`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET`. Do not reuse a value. Set a long initial `SEED_ADMIN_PASSWORD`; do not commit `.env.production` or send it to anyone.

Validate the Compose model before building:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml config --quiet
```

## 4. Build images, create containers, and enable HTTPS

Run the TLS bootstrap once, after DNS has propagated:

```bash
bash tools/deploy/init-ssl.sh
```

This command builds and starts the API, admin, and storefront containers; temporarily starts an HTTP-only Nginx container; requests one Let's Encrypt certificate covering all three domains; and recreates Nginx with the HTTPS configuration. No database container or volume is created.

If testing the certificate flow repeatedly, set `CERT_STAGING=1` in `.env.production` first to avoid Let's Encrypt rate limits. Remove it and rerun the command once for the real certificate.

Inspect the created images and containers:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml images
docker compose --env-file .env.production -f docker-compose.prod.yml ps
```

## 5. Create the initial administrator

Run this once:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml run --rm api npm run seed -w apps/api
```

After a successful seed, remove `SEED_ADMIN_PASSWORD` from `.env.production`. The existing administrator remains in the database.

## 6. Verify production

```bash
curl -fsS https://api.sijdasupershop.com/api/v1/health/ready
curl -I https://sijdasupershop.com
curl -I https://admin.sijdasupershop.com
```

Open both web applications in a browser and test admin login, a storefront product request, an uploaded image, and checkout before accepting live orders.

## 7. Deploy updates

```bash
cd /opt/supershop
git pull --ff-only
bash tools/deploy/deploy.sh
```

The deploy script always passes `.env.production` to Compose, rebuilds the images, synchronizes MongoDB indexes, recreates the application containers, and checks API/storefront health.

Useful commands:

```bash
# Follow logs
docker compose --env-file .env.production -f docker-compose.prod.yml logs -f --tail=100

# Restart one service
docker compose --env-file .env.production -f docker-compose.prod.yml restart api

# Renew certificates manually (cron also runs this twice daily)
bash tools/deploy/renew-ssl.sh

# Stop the stack without deleting database/media volumes
docker compose --env-file .env.production -f docker-compose.prod.yml down
```

Do not run `docker compose down -v` in production; `-v` deletes persistent media and certificate volumes. Atlas data is outside Docker.

## 8. Backups

Use Atlas scheduled backups as the production source of truth and test a restore before launch. For an additional manual export, install MongoDB Database Tools on the operator machine, keep its IP temporarily allowlisted in Atlas, and run:

```bash
cd /opt/supershop
./tools/ops/backup.sh
ls -lh var/backups
```

Copy backups to a separate server or object-storage account. A backup stored only on the application VPS is not sufficient disaster recovery.
