import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import type { BridgeController, BridgeStatusSnapshot } from '../bridge/bridgeController.js';
import type { LogEntry } from '../logger/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface HttpServerHandle {
  server: http.Server;
  close: () => Promise<void>;
}

export function createHttpServer(bridge: BridgeController): HttpServerHandle {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '4mb' }));

  // Healthcheck
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      status: 'healthy',
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  // Status snapshot
  app.get('/api/status', (_req: Request, res: Response) => {
    res.json(bridge.getStatusSnapshot());
  });

  // Live SSE endpoint for status & logs
  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    // Initial payload
    sendEvent('status', bridge.getStatusSnapshot());
    sendEvent('logs_init', bridge.logger.getEntries(300));

    const onStatus = (snapshot: BridgeStatusSnapshot) => sendEvent('status', snapshot);
    const onLog = (entry: LogEntry) => sendEvent('log', entry);

    bridge.on('status', onStatus);
    bridge.logger.on('log', onLog);

    // Periodic position tick while playing + keepalive
    const tickTimer = setInterval(() => {
      const snap = bridge.getStatusSnapshot();
      if (snap.nowPlaying?.state === 'playing') {
        sendEvent('status', snap);
      }
    }, 1000);

    const pingTimer = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': ping\n\n');
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(tickTimer);
      clearInterval(pingTimer);
      bridge.off('status', onStatus);
      bridge.logger.off('log', onLog);
    });
  });

  // Configuration
  app.get('/api/config', (_req: Request, res: Response) => {
    res.json(bridge.configStore.get());
  });

  app.put('/api/config', async (req: Request, res: Response) => {
    try {
      const updated = await bridge.updateConfig(req.body as Partial<Record<string, unknown>>);
      res.json({ ok: true, config: updated });
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  });

  // HEOS Discovery & Players
  app.post('/api/heos/discover', async (_req: Request, res: Response) => {
    try {
      const devices = await bridge.discoverHeos();
      res.json({ ok: true, devices });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  });

  app.get('/api/heos/players', async (_req: Request, res: Response) => {
    try {
      const players = await bridge.refreshHeosPlayers();
      res.json({ ok: true, players });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  });

  // Cast Controls
  app.post('/api/cast/pairing-code/regenerate', (_req: Request, res: Response) => {
    bridge.castManager.regeneratePairingCode();
    res.json({ ok: true });
  });

  app.post('/api/cast/restart', async (_req: Request, res: Response) => {
    try {
      await bridge.castManager.restart();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  });

  // Playback Controls
  app.post('/api/player/play-pause', async (_req: Request, res: Response) => {
    try {
      await bridge.controlPlayPause();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  });

  app.post('/api/player/stop', async (_req: Request, res: Response) => {
    try {
      await bridge.controlStop();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  });

  app.post('/api/player/next', async (_req: Request, res: Response) => {
    try {
      await bridge.controlNext();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  });

  app.post('/api/player/previous', async (_req: Request, res: Response) => {
    try {
      await bridge.controlPrevious();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  });

  app.post('/api/player/seek', async (req: Request, res: Response) => {
    try {
      const position = Number((req.body as { position?: unknown }).position);
      if (!Number.isFinite(position) || position < 0) {
        res.status(400).json({ ok: false, error: 'Ungültige Seek-Position' });
        return;
      }
      await bridge.controlSeek(position);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  });

  app.post('/api/player/volume', async (req: Request, res: Response) => {
    try {
      const body = req.body as { level?: number; muted?: boolean };
      await bridge.controlVolume(body.level, body.muted);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  });

  // yt-dlp Management
  app.get('/api/ytdlp/version', async (_req: Request, res: Response) => {
    const info = await bridge.audioPipeline.ytdlp.getVersion();
    res.json(info);
  });

  app.post('/api/ytdlp/update', async (_req: Request, res: Response) => {
    try {
      const info = await bridge.audioPipeline.ytdlp.updateBinary();
      res.json({ ok: true, ...info });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  });

  // Cookies Management
  app.get('/api/cookies', (_req: Request, res: Response) => {
    res.json(bridge.configStore.getCookiesMeta());
  });

  app.post('/api/cookies', (req: Request, res: Response) => {
    const content = (req.body as { content?: unknown }).content;
    if (typeof content !== 'string' || content.trim().length === 0) {
      res.status(400).json({ ok: false, error: 'Cookies-Inhalt darf nicht leer sein' });
      return;
    }
    bridge.configStore.saveCookies(content);
    bridge.audioPipeline.ytdlp.clearCache();
    bridge.logger.info('Cookies', 'Netscape cookies.txt gespeichert (Stream-Cache geleert)');
    bridge.broadcastStatus();
    res.json({ ok: true, cookies: bridge.configStore.getCookiesMeta() });
  });

  app.delete('/api/cookies', (_req: Request, res: Response) => {
    bridge.configStore.deleteCookies();
    bridge.audioPipeline.ytdlp.clearCache();
    bridge.logger.info('Cookies', 'cookies.txt gelöscht');
    bridge.broadcastStatus();
    res.json({ ok: true, cookies: bridge.configStore.getCookiesMeta() });
  });

  // Logs
  app.get('/api/logs', (_req: Request, res: Response) => {
    res.json({ entries: bridge.logger.getEntries(500) });
  });

  app.delete('/api/logs', (_req: Request, res: Response) => {
    bridge.logger.clear();
    res.json({ ok: true });
  });

  // Audio streaming routes
  app.use('/stream', bridge.audioPipeline.createRouter());

  // Serve built React frontend
  const webDistDir = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDistDir)) {
    app.use(express.static(webDistDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/stream/')) {
        next();
        return;
      }
      res.sendFile(path.join(webDistDir, 'index.html'));
    });
  } else {
    app.get('/', (_req: Request, res: Response) => {
      res.status(200).send('ytm-heos-bridge backend running. Build web UI with "npm run build:web".');
    });
  }

  const server = http.createServer(app);
  const port = bridge.configStore.get().network.httpPort;

  server.listen(port, '0.0.0.0', () => {
    bridge.logger.info('HTTP', `Web-UI & Audio-Stream-Server aktiv auf http://0.0.0.0:${port}`);
    bridge.logger.info('HTTP', `Erkannte Stream-Basis-URL für HEOS: ${bridge.configStore.getStreamBaseUrl()}`);
  });

  return {
    server,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}
