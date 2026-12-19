import { spawn, type ChildProcessByStdio } from 'child_process';
import type { Readable } from 'stream';
import { EventEmitter } from 'events';
import type { Request, Response } from 'express';
import type { AudioCodec } from '../config/configStore.js';
import type { AppLogger } from '../logger/logger.js';
import { getCodecProfile } from './codecs.js';
import type { ResolvedTrack } from './ytdlp.js';

interface ActiveTrackSession {
  token: string;
  track: ResolvedTrack;
  startSeconds: number;
  codec: AudioCodec;
}

export class StandardStream extends EventEmitter {
  private readonly logger: AppLogger;
  private currentSession: ActiveTrackSession | null = null;
  private activeFfmpeg: ChildProcessByStdio<null, Readable, Readable> | null = null;
  private activeResponse: Response | null = null;
  private aborted = false;

  constructor(logger: AppLogger) {
    super();
    this.logger = logger;
  }

  prepareTrack(track: ResolvedTrack, startSeconds: number, codec: AudioCodec): string {
    this.killActiveFfmpeg();
    const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    this.currentSession = {
      token,
      track,
      startSeconds: Math.max(0, startSeconds),
      codec,
    };
    const profile = getCodecProfile(codec);
    return `/stream/track/${token}.${profile.extension}`;
  }

  stop(): void {
    this.currentSession = null;
    this.killActiveFfmpeg();
  }

  private killActiveFfmpeg(): void {
    this.aborted = true;
    if (this.activeFfmpeg) {
      try {
        this.activeFfmpeg.kill('SIGKILL');
      } catch {
        // ignore
      }
      this.activeFfmpeg = null;
    }
    if (this.activeResponse && !this.activeResponse.writableEnded) {
      try {
        this.activeResponse.end();
      } catch {
        // ignore
      }
    }
    this.activeResponse = null;
  }

  handleRequest(req: Request, res: Response): void {
    const tokenParam = req.params.token ?? '';
    const dotIdx = tokenParam.lastIndexOf('.');
    const token = dotIdx !== -1 ? tokenParam.slice(0, dotIdx) : tokenParam;

    if (!this.currentSession || this.currentSession.token !== token) {
      res.status(404).send('Track-Stream nicht gefunden oder abgelaufen');
      return;
    }

    const session = this.currentSession;
    const profile = getCodecProfile(session.codec);

    res.setHeader('Content-Type', profile.mimeType);
    res.setHeader('Cache-Control', 'no-store, no-cache');
    res.setHeader('Connection', 'close');

    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }

    this.killActiveFfmpeg();
    this.aborted = false;
    this.activeResponse = res;

    const args: string[] = [
      '-hide_banner',
      '-loglevel',
      'warning',
      '-reconnect',
      '1',
      '-reconnect_streamed',
      '1',
      '-reconnect_delay_max',
      '5',
    ];

    if (session.track.userAgent) {
      args.push('-user_agent', session.track.userAgent);
    }

    if (session.track.httpHeaders) {
      const ignored = new Set(['user-agent', 'accept-encoding', 'host', 'connection', 'content-length']);
      const headerLines = Object.entries(session.track.httpHeaders)
        .filter(([k, v]) => !ignored.has(k.toLowerCase()) && typeof v === 'string' && v.length > 0)
        .map(([k, v]) => `${k}: ${v}`);
      if (headerLines.length > 0) {
        args.push('-headers', headerLines.join('\r\n') + '\r\n');
      }
    }

    if (session.startSeconds > 0.5) {
      args.push('-ss', session.startSeconds.toFixed(2));
    }

    args.push(
      '-i',
      session.track.streamUrl,
      '-vn',
      '-threads',
      '1',
      '-ar',
      '44100',
      '-ac',
      '2',
      ...profile.ffmpegArgs,
      'pipe:1',
    );

    this.logger.info(
      'Audio/Standard',
      `Starte Transcoding (${profile.codec}) für "${session.track.title}" ab ${session.startSeconds.toFixed(1)}s`,
    );

    const ffmpeg = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    this.activeFfmpeg = ffmpeg;

    res.status(200);
    ffmpeg.stdout.pipe(res);

    ffmpeg.stderr.on('data', (chunk: Buffer) => {
      const msg = chunk.toString('utf-8').trim();
      if (msg) {
        this.logger.debug('ffmpeg/Standard', msg);
      }
    });

    ffmpeg.on('error', (err) => {
      this.logger.error('Audio/Standard', `ffmpeg-Fehler: ${err.message}`);
      if (!res.writableEnded) res.end();
    });

    ffmpeg.on('close', (code) => {
      const wasAborted = this.aborted;
      if (this.activeFfmpeg === ffmpeg) {
        this.activeFfmpeg = null;
      }
      if (!res.writableEnded) {
        res.end();
      }
      if (!wasAborted && code === 0 && this.currentSession?.token === session.token) {
        this.logger.info('Audio/Standard', `Track-Stream beendet: "${session.track.title}"`);
        this.emit('trackEnded', session.track.videoId);
      }
    });

    req.on('close', () => {
      if (this.activeFfmpeg === ffmpeg) {
        this.aborted = true;
        try {
          ffmpeg.kill('SIGKILL');
        } catch {
          // ignore
        }
        this.activeFfmpeg = null;
      }
    });
  }
}
