# PM2 + Nginx cloud deployment

This guide deploys the project at:

- Storefront: `https://sijdasupershop.com`
- Admin: `https://admin.sijdasupershop.com`
- API: `https://api.sijdasupershop.com/api/v1`

PM2 runs one API process on `127.0.0.1:4000` and one Next.js process on `127.0.0.1:3000`. Nginx serves the admin build directly from `/opt/supershop/apps/admin/dist`. Keep one API process because background work and short-lived caches are process-local.

## 1. Point DNS to the cloud server

At the DNS provider, create three `A` records using the server's public IPv4 address:

| Host    | Value              |
| ------- | ------------------ |
| `@`     | `SERVER_PUBLIC_IP` |
| `admin` | `SERVER_PUBLIC_IP` |
| `api`   | `SERVER_PUBLIC_IP` |

Wait for DNS, then verify from your computer:

```bash
dig +short sijdasupershop.com
dig +short admin.sijdasupershop.com
dig +short api.sijdasupershop.com
```

All three commands must return the cloud server IP. Open inbound TCP ports `22`, `80`, and `443` in the cloud firewall/security group.

## 2. Install server packages

Use Ubuntu 22.04 or 24.04. Connect by SSH and install Nginx, Certbot, Git, and Node.js 22:

```bash
sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx git curl build-essential
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2
node --version
npm --version
pm2 --version
```

## 3. Clone and prepare the project

Run these commands as the non-root deployment user:

```bash
sudo mkdir -p /opt/supershop
sudo chown "$USER":"$USER" /opt/supershop
git clone YOUR_REPOSITORY_URL /opt/supershop
cd /opt/supershop
# Production mode may make npm omit build tools unless they are explicitly included.
npm ci --include=dev
mkdir -p var/media var/private var/logs
chmod 700 var/private
```

Allow Nginx to read uploaded media without allowing it to read private exports:

```bash
sudo chgrp -R www-data /opt/supershop/var/media
sudo chmod 2750 /opt/supershop/var/media
```

## 4. Create the production environment

```bash
cd /opt/supershop
cp .env.production.example .env.production
chmod 600 .env.production
nano .env.production
```

Set the Atlas URI and three different generated secrets. For PM2, these paths and the internal API URL must be:

```dotenv
NODE_ENV=production
API_PORT=4000
TRUST_PROXY=1
MONGO_URI=mongodb+srv://USERNAME:PASSWORD@CLUSTER/supershop?retryWrites=true&w=majority
API_PUBLIC_URL=https://api.sijdasupershop.com
STOREFRONT_URL=https://sijdasupershop.com
ADMIN_URL=https://admin.sijdasupershop.com
SITE_URL=https://sijdasupershop.com
API_INTERNAL_URL=http://127.0.0.1:4000
VITE_API_URL=/api/v1
CORS_ORIGINS=https://sijdasupershop.com,https://admin.sijdasupershop.com
COOKIE_DOMAIN=.sijdasupershop.com
MEDIA_LOCAL_DIR=/opt/supershop/var/media
MEDIA_PUBLIC_URL=https://api.sijdasupershop.com/media
PRIVATE_FILES_DIR=/opt/supershop/var/private
```

Generate each secret separately and paste the results into `MASTER_KEY`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET`:

```bash
openssl rand -base64 32
openssl rand -base64 32
openssl rand -base64 32
```

In MongoDB Atlas, allow the server's public IP under Network Access and create a database user for this application.

## 5. Build the storefront and admin panel

The server needs the workspace build dependencies during this step. Confirm that the clean install completed and that both framework executables are present before building:

```bash
cd /opt/supershop
npm ci --include=dev
test -f node_modules/next/dist/bin/next
test -f node_modules/vite/bin/vite.js
npm ls next vite
```

If either `test` command fails, stop here: inspect the `npm ci --include=dev` output and do not start PM2 with an incomplete install. Load the root production environment explicitly for both builds:

```bash
cd /opt/supershop
node --env-file=.env.production node_modules/next/dist/bin/next build apps/storefront
cd /opt/supershop/apps/admin
node --env-file=../../.env.production ../../node_modules/vite/bin/vite.js build
cd /opt/supershop
test -f apps/admin/dist/index.html
test -f apps/storefront/.next/BUILD_ID
```

## 6. Start the API and storefront with PM2

```bash
cd /opt/supershop
pm2 start tools/deploy/pm2/ecosystem.config.cjs
pm2 save
pm2 status
```

Enable restart after reboot. PM2 prints a command containing the current username and home directory; run that printed command with `sudo`, then save again:

```bash
pm2 startup systemd
pm2 save
```

Verify both private services before configuring Nginx:

```bash
curl -fsS http://127.0.0.1:4000/api/v1/health/ready
curl -I http://127.0.0.1:3000/
pm2 logs --lines 50
```

The API response must contain `"status":"ready"`; the storefront must return HTTP `200` or a locale redirect.

## 7. Obtain the TLS certificate

Create a temporary HTTP-only Nginx site so Certbot can validate all three names:

```bash
sudo mkdir -p /var/www/certbot
sudo tee /etc/nginx/sites-available/supershop-bootstrap >/dev/null <<'NGINX'
server {
    listen 80;
    listen [::]:80;
    server_name sijdasupershop.com admin.sijdasupershop.com api.sijdasupershop.com;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 200 "TLS setup in progress\n"; }
}
NGINX
sudo rm -f /etc/nginx/sites-enabled/default
sudo ln -sfn /etc/nginx/sites-available/supershop-bootstrap /etc/nginx/sites-enabled/supershop-bootstrap
sudo nginx -t
sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/certbot \
  --cert-name sijdasupershop.com \
  -d sijdasupershop.com \
  -d admin.sijdasupershop.com \
  -d api.sijdasupershop.com
```

## 8. Install `/etc/nginx/sites-available/supershop`

Copy the tested final configuration from the repository:

```bash
cd /opt/supershop
sudo cp tools/deploy/nginx/sites-available/supershop /etc/nginx/sites-available/supershop
sudo rm -f /etc/nginx/sites-enabled/supershop-bootstrap
sudo ln -sfn /etc/nginx/sites-available/supershop /etc/nginx/sites-enabled/supershop
sudo nginx -t
sudo systemctl reload nginx
sudo systemctl enable nginx
```

`/etc/nginx/sites-enabled/supershop` must be a symbolic link, not a second copied file. Verify it:

```bash
ls -l /etc/nginx/sites-enabled/supershop
```

## 9. Seed the first administrator

Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, and a temporary strong `SEED_ADMIN_PASSWORD` in `.env.production`, then run:

```bash
cd /opt/supershop
node --env-file=.env.production apps/api/src/seed/run.js
```

After successful login, remove `SEED_ADMIN_PASSWORD` from `.env.production` and run `pm2 restart supershop-api --update-env`.

## 10. Verify every public endpoint

```bash
curl -I https://sijdasupershop.com
curl -I https://admin.sijdasupershop.com
curl -fsS https://api.sijdasupershop.com/api/v1/health/ready
curl -I https://api.sijdasupershop.com/media/healthcheck-missing.webp
sudo nginx -t
pm2 status
```

Expected results:

- Storefront: HTTP `200` or its normal locale redirect.
- Admin: HTTP `200` and the React application loads.
- API health: HTTP `200` with database check `true`.
- The deliberately missing media file: HTTP `404`; an uploaded file URL must return `200`.
- PM2: both `supershop-api` and `supershop-storefront` show `online`.

Use browser developer tools on both sites and confirm `/api/v1/...` requests return through the same hostname without CORS or mixed-content errors.

## 11. Deploy later updates

```bash
cd /opt/supershop
git pull --ff-only
npm ci --include=dev
node --env-file=.env.production node_modules/next/dist/bin/next build apps/storefront
cd /opt/supershop/apps/admin
node --env-file=../../.env.production ../../node_modules/vite/bin/vite.js build
cd /opt/supershop
pm2 reload tools/deploy/pm2/ecosystem.config.cjs --update-env
pm2 save
sudo nginx -t && sudo systemctl reload nginx
```

Useful diagnostics:

```bash
pm2 status
pm2 logs supershop-api --lines 100
pm2 logs supershop-storefront --lines 100
sudo tail -n 100 /var/log/nginx/supershop-api.error.log
sudo tail -n 100 /var/log/nginx/supershop-storefront.error.log
sudo certbot renew --dry-run
```
