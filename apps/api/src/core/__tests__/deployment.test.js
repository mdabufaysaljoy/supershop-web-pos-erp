import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '../../../../../');

describe('Production Deployment Hardening (P10.27)', () => {
  it('all production Dockerfiles exist', () => {
    const files = [
      'apps/api/Dockerfile',
      'apps/admin/Dockerfile',
      'apps/admin/nginx.conf',
      'apps/storefront/Dockerfile',
    ];
    for (const f of files) {
      const full = path.join(ROOT_DIR, f);
      expect(fs.existsSync(full), `File ${f} should exist`).toBe(true);
      const content = fs.readFileSync(full, 'utf8');
      expect(content.length).toBeGreaterThan(50);
    }
  });

  it('docker-compose.prod.yml exists and declares all required services and volumes', () => {
    const composePath = path.join(ROOT_DIR, 'docker-compose.prod.yml');
    expect(fs.existsSync(composePath)).toBe(true);

    const content = fs.readFileSync(composePath, 'utf8');
    const requiredServices = ['api:', 'admin:', 'storefront:', 'nginx:'];
    for (const svc of requiredServices) {
      expect(content).toContain(svc);
    }

    const requiredVolumes = ['media-data:', 'certbot-etc:'];
    for (const vol of requiredVolumes) {
      expect(content).toContain(vol);
    }

    // Verify log rotation is configured
    expect(content).toContain('max-size:');
    expect(content).toContain('max-file:');
    expect(content).not.toContain('image: mongo:');
    expect(content).not.toContain('mongo-data:');
    expect(content).not.toContain('MONGO_URI=mongodb://mongo:');
    expect(content).not.toContain('redis:');
    expect(content).not.toContain('REDIS_URL');

    const localCompose = fs.readFileSync(path.join(ROOT_DIR, 'docker-compose.yml'), 'utf8');
    expect(localCompose).not.toContain('image: mongo:');
    expect(localCompose).not.toContain('mongo-data:');
    expect(localCompose).toContain('MongoDB is hosted by Atlas');
  });

  it('nginx configuration files exist with security headers and caching', () => {
    const nginxConf = path.join(ROOT_DIR, 'tools/deploy/nginx/nginx.conf');
    const siteConf = path.join(ROOT_DIR, 'tools/deploy/nginx/conf.d/supershop.conf');
    const bootstrapConf = path.join(ROOT_DIR, 'tools/deploy/nginx/conf.d/bootstrap.conf');

    expect(fs.existsSync(nginxConf)).toBe(true);
    expect(fs.existsSync(siteConf)).toBe(true);
    expect(fs.existsSync(bootstrapConf)).toBe(true);

    const siteContent = fs.readFileSync(siteConf, 'utf8');
    expect(siteContent).toContain('upstream api_backend');
    expect(siteContent).toContain('upstream storefront_backend');
    expect(siteContent).toContain('upstream admin_backend');
    expect(siteContent).toContain('Strict-Transport-Security');
    expect(siteContent).toContain('X-Content-Type-Options');
    expect(siteContent).toContain('location /media/');
    expect(siteContent).toContain('server_name sijdasupershop.com;');
    expect(siteContent).toContain('server_name admin.sijdasupershop.com;');
    expect(siteContent).toContain('server_name api.sijdasupershop.com;');
    expect(siteContent).not.toContain('server_name _;');

    const bootstrapContent = fs.readFileSync(bootstrapConf, 'utf8');
    expect(bootstrapContent).toContain('location /.well-known/acme-challenge/');
    expect(bootstrapContent).toContain('location = /nginx-health');
    expect(bootstrapContent).not.toContain('listen 443');
  });

  it('deployment scripts exist and are executable', () => {
    const scripts = [
      'tools/deploy/vps-setup.sh',
      'tools/deploy/deploy.sh',
      'tools/deploy/init-ssl.sh',
      'tools/deploy/renew-ssl.sh',
    ];

    for (const script of scripts) {
      const full = path.join(ROOT_DIR, script);
      expect(fs.existsSync(full), `${script} must exist`).toBe(true);
      const stat = fs.statSync(full);
      expect(stat.mode & 0o111, `${script} must be executable`).toBeTruthy();
    }
  });

  it('.env.production.example contains all required environment variables and passes validation', () => {
    const envExamplePath = path.join(ROOT_DIR, '.env.production.example');
    expect(fs.existsSync(envExamplePath)).toBe(true);

    const lines = fs.readFileSync(envExamplePath, 'utf8').split('\n');
    const parsed = {};
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx > 0) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim();
        parsed[key] = val;
      }
    }

    // Provide dummy production-valid secrets to test that the schema succeeds with real production settings
    const testConfig = {
      ...parsed,
      NODE_ENV: 'production',
      MONGO_URI:
        'mongodb+srv://user:password@cluster.example.mongodb.net/supershop?retryWrites=true&w=majority',
      MASTER_KEY: Buffer.alloc(32, 1).toString('base64'),
      JWT_ACCESS_SECRET: 'access-secret-production-valid-length-32-chars-long',
      JWT_REFRESH_SECRET: 'refresh-secret-production-valid-length-32-chars-long',
    };

    const loaded = loadConfig(testConfig);
    expect(loaded.NODE_ENV).toBe('production');
    expect(loaded.TRUST_PROXY).toBe(1);
    expect(loaded.MEDIA_STORAGE).toBe('local');
    expect(loaded.API_PORT).toBe(4000);
    expect(loaded.API_PUBLIC_URL).toBe('https://api.sijdasupershop.com');
    expect(loaded.STOREFRONT_URL).toBe('https://sijdasupershop.com');
    expect(loaded.ADMIN_URL).toBe('https://admin.sijdasupershop.com');
    expect(parsed.CORS_ORIGINS).toContain('https://admin.sijdasupershop.com');
    expect(parsed.MONGO_URI).toMatch(/^mongodb\+srv:\/\//);
  });

  it('deployment uses the production env file for Compose interpolation', () => {
    const deploy = fs.readFileSync(path.join(ROOT_DIR, 'tools/deploy/deploy.sh'), 'utf8');
    const initSsl = fs.readFileSync(path.join(ROOT_DIR, 'tools/deploy/init-ssl.sh'), 'utf8');
    const compose = fs.readFileSync(path.join(ROOT_DIR, 'docker-compose.prod.yml'), 'utf8');

    expect(deploy).toContain('docker compose --env-file "${ENV_FILE}"');
    expect(initSsl).toContain('docker compose --env-file "${ENV_FILE}"');
    expect(initSsl).toContain('bootstrap.conf');
    expect(deploy).not.toContain('exec -T mongo');
    expect(initSsl).not.toContain('up -d mongo');
    expect(compose).toContain('API_INTERNAL_URL=${API_INTERNAL_URL:-http://api:4000}');
    expect(compose).toContain('SITE_URL: ${SITE_URL}');
    expect(compose).toContain('/api/v1/health/ready');
    expect(deploy).toContain('--connect-timeout 2 --max-time 5');
  });

  it('CI/CD deploy workflow exists and is properly structured', () => {
    const workflowPath = path.join(ROOT_DIR, '.github/workflows/deploy.yml');
    expect(fs.existsSync(workflowPath)).toBe(true);

    const content = fs.readFileSync(workflowPath, 'utf8');
    expect(content).toContain('name: Deploy to Production (VPS)');
    expect(content).toContain('secrets.VPS_HOST');
    expect(content).toContain('tools/deploy/deploy.sh');
  });

  it('provides a safe single-process PM2 topology for host deployments', async () => {
    const ecosystemPath = path.join(ROOT_DIR, 'tools/deploy/pm2/ecosystem.config.cjs');
    expect(fs.existsSync(ecosystemPath)).toBe(true);

    const { default: ecosystem } = await import(`${ecosystemPath}?test=${Date.now()}`);
    expect(ecosystem.apps.map((app) => app.name)).toEqual([
      'supershop-api',
      'supershop-storefront',
    ]);

    const api = ecosystem.apps.find((app) => app.name === 'supershop-api');
    const storefront = ecosystem.apps.find((app) => app.name === 'supershop-storefront');
    expect(api).toMatchObject({
      script: 'apps/api/src/server.js',
      instances: 1,
      exec_mode: 'fork',
    });
    expect(api.node_args).toContain('--env-file=.env.production');
    expect(storefront).toMatchObject({
      script: 'node_modules/next/dist/bin/next',
      instances: 1,
      exec_mode: 'fork',
    });
    expect(storefront.args).toContain('-H 127.0.0.1 -p 3000');
  });

  it('provides the system Nginx site and an explicit enablement symlink', () => {
    const sitePath = path.join(ROOT_DIR, 'tools/deploy/nginx/sites-available/supershop');
    const guidePath = path.join(ROOT_DIR, 'docs/PM2_DEPLOYMENT.md');
    const site = fs.readFileSync(sitePath, 'utf8');
    const guide = fs.readFileSync(guidePath, 'utf8');

    expect(site).toContain('server 127.0.0.1:4000;');
    expect(site).toContain('server 127.0.0.1:3000;');
    expect(site).toContain('server_name sijdasupershop.com;');
    expect(site).toContain('server_name admin.sijdasupershop.com;');
    expect(site).toContain('server_name api.sijdasupershop.com;');
    expect(site).toContain('root /opt/supershop/apps/admin/dist;');
    expect(site).toContain('alias /opt/supershop/var/media/;');
    expect(site).toContain('location /api/');
    expect(site).toContain('/etc/letsencrypt/live/sijdasupershop.com/fullchain.pem');
    expect(guide).toContain(
      'ln -sfn /etc/nginx/sites-available/supershop /etc/nginx/sites-enabled/supershop',
    );
    expect(guide.match(/npm ci --include=dev/g)?.length).toBeGreaterThanOrEqual(3);
    expect(guide).toContain('test -f node_modules/next/dist/bin/next');
    expect(guide).toContain('test -f node_modules/vite/bin/vite.js');
    expect(guide).toContain('curl -fsS https://api.sijdasupershop.com/api/v1/health/ready');
  });
});
