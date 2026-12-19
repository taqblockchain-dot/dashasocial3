import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { config, ensureStorageDirectories } from './src/server/config';
import { logStructured } from './src/server/core/logger';
import { securityHeadersMiddleware } from './src/server/core/security';
import { getDb } from './src/server/db/database';
import { createApiRouter } from './src/server/api/routes';
import { startAutomationScheduler } from './src/server/services/factory_service';

async function bootstrap() {
  ensureStorageDirectories();
  const db = getDb();
  if (config.socialEncryptionKeyIsEphemeral) {
    logStructured('warn', 'ephemeral_encryption_key', {
      message: 'SOCIAL_CREDENTIALS_ENCRYPTION_KEY is not set; stored social tokens may become unreadable after restart. Set a persistent key in .env on your VPS.',
    });
  }
  startAutomationScheduler(db);

  // Worker recovery: any jobs left RUNNING during an unexpected server crash are cleanly marked FAILED
  const stale = db
    .prepare(
      `UPDATE render_jobs
       SET status = 'FAILED', error_message = 'Recovered stale job after worker restart.', completed_at = datetime('now')
       WHERE status IN ('RUNNING', 'PENDING')`
    )
    .run();
  if (stale.changes > 0) {
    logStructured('warn', 'worker_recovery', { recoveredStaleJobs: stale.changes });
  }

  const app = express();
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);

  // Explicit CORS allowlist (never wildcard * with credentials)
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && config.allowedOrigins.length > 0 && config.allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  // Structured HTTP request timing log
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api/')) {
      next();
      return;
    }
    const start = Date.now();
    res.on('finish', () => {
      logStructured('info', 'http_request', {
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  });

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Versioned REST API
  app.use('/api/v1', createApiRouter());

  // Root health aliases required by spec
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'dashamarg-content-factory', runtimeLlmCalls: 0 });
  });
  app.get('/ready', (_req, res) => {
    try {
      db.prepare('SELECT 1').get();
      res.json({ ready: true, database: 'connected' });
    } catch (err) {
      res.status(503).json({ ready: false, error: err instanceof Error ? err.message : 'unavailable' });
    }
  });

  if (config.nodeEnv !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(config.port, '0.0.0.0', () => {
    logStructured('info', 'server_started', {
      port: config.port,
      nodeEnv: config.nodeEnv,
      runtimeLlmCalls: 0,
    });
  });
}

bootstrap().catch((err) => {
  logStructured('error', 'server_boot_failed', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
