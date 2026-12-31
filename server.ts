import fs from 'node:fs';
import dotenv from 'dotenv';
if (!process.env.VERCEL && !process.env.VERCEL_ENV) {
  if (fs.existsSync('.env')) {
    dotenv.config({ override: true });
  } else {
    dotenv.config();
  }
}
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createApiApp } from './server/createApp.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = createApiApp();
  const httpServer = http.createServer(app);

  // =========================================================
  // VITE DEV MIDDLEWARE OR PRODUCTION STATIC ASSETS
  // =========================================================
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: !disableHmr,
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mana Grocery server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
