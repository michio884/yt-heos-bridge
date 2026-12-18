import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import type { ConfigStore } from '../config/configStore.js';
import type { AppLogger } from '../logger/logger.js';

export interface ResolvedTrack {
  videoId: string;
  title: string;
  artist: string;
  album: string;
  thumbnail: string;
  duration: number;
  streamUrl: string;
  userAgent?: string;
  httpHeaders?: Record<string, string>;
  resolvedAt: number;
}

interface CacheEntry {
  track: ResolvedTrack;
  expiresAt: number;
}

const CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes
const YTDLP_RELEASE_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp';

export class YtDlpService {
  private readonly configStore: ConfigStore;
  private readonly logger: AppLogger;
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inFlight = new Map<string, Promise<ResolvedTrack>>();
  private updating = false;

  constructor(configStore: ConfigStore, logger: AppLogger) {
    this.configStore = configStore;
    this.logger = logger;
  }

  getBinaryPath(): string {
    const customBin = path.join(this.configStore.getDataDir(), 'bin', 'yt-dlp');
    if (fs.existsSync(customBin)) {
      return customBin;
    }
    return process.env.YTDLP_PATH || 'yt-dlp';
  }

  private execYtDlp(args: string[], timeoutMs = 25000): Promise<{ stdout: string; stderr: string }> {
    const bin = this.getBinaryPath();
    return new Promise((resolve, reject) => {
      const proc = spawn(bin, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';
      let settled = false;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          proc.kill('SIGKILL');
          reject(new Error(`yt-dlp Zeitüberschreitung nach ${timeoutMs / 1000}s`));
        }
      }, timeoutMs);

      proc.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf-8');
      });

      proc.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf-8');
      });

      proc.on('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(`yt-dlp konnte nicht gestartet werden (${bin}): ${err.message}`));
        }
      });

      proc.on('close', (code) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          if (code === 0) {
            resolve({ stdout, stderr });
          } else {
            reject(new Error(`yt-dlp fehlgeschlagen (Code ${code}): ${stderr.trim() || stdout.trim()}`));
          }
        }
      });
    });
  }

  async getVersion(): Promise<{ version: string; binaryPath: string }> {
    const bin = this.getBinaryPath();
    try {
      const { stdout } = await this.execYtDlp(['--version'], 8000);
      return {
        version: stdout.trim() || 'unbekannt',
        binaryPath: bin,
      };
    } catch (err) {
      this.logger.warn('yt-dlp', `Version konnte nicht abgefragt werden: ${(err as Error).message}`);
      return {
        version: 'nicht gefunden',
        binaryPath: bin,
      };
    }
  }

  async updateBinary(): Promise<{ version: string; binaryPath: string }> {
    if (this.updating) {
      throw new Error('yt-dlp Update läuft bereits');
    }
    this.updating = true;
    try {
      const targetDir = path.join(this.configStore.getDataDir(), 'bin');
      fs.mkdirSync(targetDir, { recursive: true });
      const targetPath = path.join(targetDir, 'yt-dlp');
      const tmpPath = `${targetPath}.tmp`;

      this.logger.info('yt-dlp', `Lade neueste yt-dlp Version von ${YTDLP_RELEASE_URL}...`);
      const response = await fetch(YTDLP_RELEASE_URL, { redirect: 'follow' });
      if (!response.ok) {
        throw new Error(`Download fehlgeschlagen: HTTP ${response.status} ${response.statusText}`);
      }

      const arrayBuf = await response.arrayBuffer();
      fs.writeFileSync(tmpPath, Buffer.from(arrayBuf), { mode: 0o755 });
      fs.chmodSync(tmpPath, 0o755);
      fs.renameSync(tmpPath, targetPath);

      this.cache.clear();
      const info = await this.getVersion();
      this.logger.info('yt-dlp', `yt-dlp erfolgreich aktualisiert auf Version ${info.version} (${info.binaryPath})`);
      return info;
    } finally {
      this.updating = false;
    }
  }

  clearCache(): void {
    this.cache.clear();
  }

  invalidateTrack(videoId: string): void {
    this.cache.delete(videoId);
  }

  buildDownloadPipeArgs(videoId: string): string[] {
    const url = `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
    const args = [
      '--no-playlist',
      '--no-warnings',
      '--no-check-certificates',
      '-f',
      'bestaudio/best',
      '-o',
      '-',
    ];
    if (this.configStore.hasCookies()) {
      args.push('--cookies', this.configStore.getCookiesPath());
    }
    args.push(url);
    return args;
  }

  getCached(videoId: string): ResolvedTrack | null {
    const entry = this.cache.get(videoId);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(videoId);
      return null;
    }
    return entry.track;
  }

  async resolveTrack(videoId: string, forceRefresh = false): Promise<ResolvedTrack> {
    if (!forceRefresh) {
      const cached = this.getCached(videoId);
      if (cached) {
        this.logger.debug('yt-dlp', `Cache-Treffer für ${videoId} (${cached.title})`);
        return cached;
      }
    }

    const existing = this.inFlight.get(videoId);
    if (existing && !forceRefresh) {
      return existing;
    }

    const promise = this.doResolveTrack(videoId).finally(() => {
      this.inFlight.delete(videoId);
    });
    this.inFlight.set(videoId, promise);
    return promise;
  }

  prefetch(videoId: string): void {
    if (this.getCached(videoId) || this.inFlight.has(videoId)) {
      return;
    }
    this.logger.debug('yt-dlp', `Pre-Fetching nächsten Track: ${videoId}`);
    this.resolveTrack(videoId)
      .then((t) => {
        this.logger.info('yt-dlp', `Pre-Fetch abgeschlossen: ${t.artist} – ${t.title}`);
      })
      .catch((err) => {
        this.logger.warn('yt-dlp', `Pre-Fetch für ${videoId} fehlgeschlagen: ${(err as Error).message}`);
      });
  }

  private async doResolveTrack(videoId: string): Promise<ResolvedTrack> {
    const url = `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
    const args = [
      '--no-playlist',
      '--no-warnings',
      '--no-check-certificates',
      '-f',
      'bestaudio[protocol=https]/bestaudio[protocol=http]/bestaudio/best',
      '--dump-single-json',
    ];

    if (this.configStore.hasCookies()) {
      args.push('--cookies', this.configStore.getCookiesPath());
    }

    args.push(url);

    this.logger.info('yt-dlp', `Löse Stream-URL für ${videoId} auf...`);
    const { stdout } = await this.execYtDlp(args, 30000);
    const json = JSON.parse(stdout) as Record<string, unknown>;

    let streamUrl = typeof json.url === 'string' ? json.url : '';
    let userAgent: string | undefined;

    const httpHeaders = json.http_headers as Record<string, string> | undefined;
    if (httpHeaders?.['User-Agent']) {
      userAgent = httpHeaders['User-Agent'];
    }

    if (!streamUrl && Array.isArray(json.requested_formats)) {
      const audioFmt = (json.requested_formats as Array<Record<string, unknown>>).find(
        (f) => f.acodec && f.acodec !== 'none' && typeof f.url === 'string',
      );
      if (audioFmt && typeof audioFmt.url === 'string') {
        streamUrl = audioFmt.url;
      }
    }

    if (!streamUrl) {
      throw new Error(`Keine Audio-Stream-URL für ${videoId} gefunden`);
    }

    const title = (typeof json.track === 'string' && json.track) ||
      (typeof json.title === 'string' && json.title) ||
      videoId;

    const artist =
      (typeof json.artist === 'string' && json.artist) ||
      (typeof json.creator === 'string' && json.creator) ||
      (typeof json.uploader === 'string' && json.uploader.replace(/\s*-\s*Topic$/i, '')) ||
      (typeof json.channel === 'string' && json.channel.replace(/\s*-\s*Topic$/i, '')) ||
      'Unbekannter Interpret';

    const album = typeof json.album === 'string' ? json.album : '';

    let thumbnail = typeof json.thumbnail === 'string' ? json.thumbnail : '';
    if (Array.isArray(json.thumbnails) && json.thumbnails.length > 0) {
      const thumbs = json.thumbnails as Array<{ url?: string; width?: number; height?: number }>;
      const sorted = [...thumbs]
        .filter((t) => typeof t.url === 'string')
        .sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
      if (sorted[0]?.url) {
        thumbnail = sorted[0].url;
      }
    }

    const duration = typeof json.duration === 'number' && Number.isFinite(json.duration) ? json.duration : 0;

    const resolved: ResolvedTrack = {
      videoId,
      title,
      artist,
      album,
      thumbnail,
      duration,
      streamUrl,
      userAgent,
      httpHeaders,
      resolvedAt: Date.now(),
    };

    this.cache.set(videoId, {
      track: resolved,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    this.logger.info('yt-dlp', `Aufgelöst: ${artist} – ${title} (${Math.round(duration)}s)`);
    return resolved;
  }
}
