const path = require('node:path');

const root = path.resolve(__dirname, '../../..');
const envFile = '.env.production';

module.exports = {
  apps: [
    {
      name: 'supershop-api',
      cwd: root,
      script: 'apps/api/src/server.js',
      interpreter: process.execPath,
      node_args: `--env-file=${envFile}`,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      kill_timeout: 20_000,
      listen_timeout: 20_000,
      time: true,
      merge_logs: true,
      output: 'var/logs/api-output.log',
      error: 'var/logs/api-error.log',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'supershop-storefront',
      cwd: root,
      script: 'node_modules/next/dist/bin/next',
      args: 'start apps/storefront -H 127.0.0.1 -p 3000',
      interpreter: process.execPath,
      node_args: `--env-file=${envFile}`,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      kill_timeout: 15_000,
      listen_timeout: 20_000,
      time: true,
      merge_logs: true,
      output: 'var/logs/storefront-output.log',
      error: 'var/logs/storefront-error.log',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
