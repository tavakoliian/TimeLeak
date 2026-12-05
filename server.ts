import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createJsonDatabase } from './server/jsonDb.ts';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const DATA_DIR = path.resolve(import.meta.dirname, 'data');

async function startServer() {
  const db = createJsonDatabase(DATA_DIR);
  await db.init();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/db', async (_req, res) => {
    try {
      const snapshot = await db.getSnapshot();
      res.json(snapshot);
    } catch {
      res.status(500).json({ error: 'خطا در خواندن فایل‌های پایگاه داده.' });
    }
  });

  app.put('/api/workspace', async (req, res) => {
    try {
      const saved = await db.saveWorkspace(req.body);
      res.json({ ok: true, workspace: saved });
    } catch (err) {
      if (err instanceof Error && err.message === 'INVALID_WORKSPACE_PAYLOAD') {
        res.status(400).json({ error: 'ساختار داده‌های برد و دسته‌بندی نامعتبر است.' });
        return;
      }
      res.status(500).json({ error: 'خطا در ذخیره‌سازی بردها و دسته‌بندی‌ها.' });
    }
  });

  app.put('/api/focus-sessions', async (req, res) => {
    try {
      const saved = await db.saveFocusSessions(req.body);
      res.json({ ok: true, focusSessions: saved });
    } catch (err) {
      if (err instanceof Error && err.message === 'INVALID_FOCUS_SESSIONS_PAYLOAD') {
        res.status(400).json({ error: 'ساختار داده‌های نشست‌های تمرکز نامعتبر است.' });
        return;
      }
      res.status(500).json({ error: 'خطا در ذخیره‌سازی تاریخچه زمان‌سنج.' });
    }
  });

  app.put('/api/daily-summaries', async (req, res) => {
    try {
      const saved = await db.saveDailySummaries(req.body);
      res.json({ ok: true, dailySummaries: saved });
    } catch (err) {
      if (err instanceof Error && err.message === 'INVALID_DAILY_SUMMARIES_PAYLOAD') {
        res.status(400).json({ error: 'ساختار داده‌های خلاصه روزانه نامعتبر است.' });
        return;
      }
      res.status(500).json({ error: 'خطا در ذخیره‌سازی خلاصه روزانه.' });
    }
  });

  app.put('/api/active-timer', async (req, res) => {
    try {
      const saved = await db.saveActiveTimer(req.body);
      res.json({ ok: true, activeTimer: saved });
    } catch (err) {
      if (err instanceof Error && err.message === 'INVALID_ACTIVE_TIMER_PAYLOAD') {
        res.status(400).json({ error: 'ساختار وضعیت فعلی زمان‌سنج نامعتبر است.' });
        return;
      }
      res.status(500).json({ error: 'خطا در ذخیره‌سازی وضعیت زمان‌سنج.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://localhost:${PORT} (JSON DB: ${DATA_DIR})`);
  });

  const shutdown = async () => {
    await db.flush();
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
