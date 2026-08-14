module.exports = {
  apps: [
    {
      name: 'pasteur-web',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3000',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'pasteur-hunter-daemon',
      script: 'npx',
      args: 'tsx scripts/worker-daemon.ts',
      instances: 1,
      autorestart: true,
      restart_delay: 5000,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
