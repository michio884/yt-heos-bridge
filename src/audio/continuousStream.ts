import {
  spawn,
  type ChildProcess,
  type ChildProcessWithoutNullStreams,
} from 'child_process';
import { EventEmitter } from 'events';
import type { Request, Response } from 'express';
import type { AudioCodec } from '../config/configStore.js';
import type { AppLogger } from '../logger/logger.js';
import {
  getCodecProfile,
  PCM_BYTES_PER_SECOND,
  PCM_CHANNELS,
  PCM_CHUNK_BYTES,
  PCM_SAMPLE_RATE,
  PCM_TICK_MS,
} from './codecs.js';
import type { ResolvedTrack, YtDlpService } from './ytdlp.js';

const SILENCE_CHUNK = Buffer.alloc(PCM_CHUNK_BYTES);
const HIGH_WATER_BYTES = PCM_BYTES_PER_SECOND * 2; // 2s PCM buffer
const LOW_WATER_BYTES = PCM_BYTES_PER_SECOND * 1; // 1s PCM buffer

type MixerState = 'idle' | 'playing' | 'paused';

const IGNORED_FFMPEG_HEADERS = new Set([
  'user-agent',
  'accept-encoding',
  'host',
  'connection',
  'content-length',
]);

function buildFfmpegHeaderArg(headers?: Record<string, string>): string | null {
  if (!headers) return null;
  const lines = Object.entries(headers)
    .filter(([k, v]) => !IGNORED_FFMPEG_HEADERS.has(k.toLowerCase()) && typeof v === 'string' && v.length > 0)
    .map(([k, v]) => `${k}: ${v}`);
  if (lines.length === 0) return null;
  return lines.join('\r\n') + '\r\n';
}

export class ContinuousStream extends EventEmitter {
  private readonly logger: AppLogger;
  private readonly ytdlp: YtDlpService;
  private codec: AudioCodec = 'flac';
  private idleTimeoutMinutes = 5;

  private mixerState: MixerState = 'idle';
  private streamActive = false;
  private sessionId = '';

  // Decoder (short-lived per track; optionally fed by yt-dlp pipe fallback)
  private decoder: ChildProcess | null = null;
  private ytdlpFeeder: ChildProcess | null = null;
  private decoderEnded = false;
  private decoderPaused = false;
  private decoderBytesProduced = 0;
  private currentVideoId: string | null = null;
  private trackEndNotified = false;

  // PCM queue
  private pcmChunks: Buffer[] = [];
  private pcmBufferedBytes = 0;

  // Encoder (long-lived per HTTP client connection)
  private encoder: ChildProcessWithoutNullStreams | null = null;
  private clientRes: Response | null = null;

  // Drift-free real-time pacer
  private pacerTimer: NodeJS.Timeout | null = null;
  private nextTickNs = 0n;

  // Idle timeout timer
  private idleTimer: NodeJS.Timeout | null = null;
  private clientDisconnectTimer: NodeJS.Timeout | null = null;

  constructor(logger: AppLogger, ytdlp: YtDlpService) {
    super();
    this.logger = logger;
    this.ytdlp = ytdlp;
  }

  configure(codec: AudioCodec, idleTimeoutMinutes: number): void {
    const codecChanged = this.codec !== codec;
    this.codec = codec;
    this.idleTimeoutMinutes = idleTimeoutMinutes;

    if (this.mixerState !== 'playing') {
      this.resetIdleTimer();
    }

    if (codecChanged && this.streamActive) {
      this.logger.info('Audio/Continuous', `Codec geändert auf ${codec} — Stream wird beim nächsten Start neu aufgebaut.`);
    }
  }

  isStreamActive(): boolean {
    return this.streamActive;
  }

  hasConnectedClient(): boolean {
    return this.clientRes !== null && !this.clientRes.writableEnded;
  }

  /**
   * Ensures the continuous stream session is active and returns the HTTP path for HEOS.
   */
  ensureStreamPath(): { path: string; isNewSession: boolean } {
    const profile = getCodecProfile(this.codec);
    if (!this.streamActive || !this.hasConnectedClient()) {
      this.sessionId = Date.now().toString(36);
      this.streamActive = true;
      this.startPacer();
      return {
        path: `/stream/live.${profile.extension}?sid=${this.sessionId}`,
        isNewSession: true,
      };
    }
    return {
      path: `/stream/live.${profile.extension}?sid=${this.sessionId}`,
      isNewSession: false,
    };
  }

  /**
   * Loads a track into the running PCM mixer without interrupting the encoder or HEOS connection.
   */
  loadTrack(track: ResolvedTrack, startSeconds = 0): void {
    this.clearIdleTimer();
    this.killDecoder();
    this.clearPcmBuffer();

    this.currentVideoId = track.videoId;
    this.decoderEnded = false;
    this.decoderPaused = false;
    this.decoderBytesProduced = 0;
    this.trackEndNotified = false;
    this.mixerState = 'playing';

    if (!this.streamActive) {
      this.streamActive = true;
    }
    this.startPacer();

    this.spawnDirectDecoder(track, startSeconds);
  }

  private spawnDirectDecoder(track: ResolvedTrack, startSeconds: number): void {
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

    if (track.userAgent) {
      args.push('-user_agent', track.userAgent);
    }

    const headerStr = buildFfmpegHeaderArg(track.httpHeaders);
    if (headerStr) {
      args.push('-headers', headerStr);
    }

    if (startSeconds > 0.5) {
      args.push('-ss', startSeconds.toFixed(2));
    }

    args.push(
      '-i',
      track.streamUrl,
      '-vn',
      '-f',
      's16le',
      '-ar',
      String(PCM_SAMPLE_RATE),
      '-ac',
      String(PCM_CHANNELS),
      'pipe:1',
    );

    this.logger.info(
      'Audio/Continuous',
      `Starte PCM-Decoder für "${track.title}" ab ${startSeconds.toFixed(1)}s`,
    );

    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    this.decoder = proc;
    const stderrLines: string[] = [];

    proc.stdout.on('data', (chunk: Buffer) => {
      if (this.decoder !== proc) return;
      this.decoderBytesProduced += chunk.length;
      this.pcmChunks.push(chunk);
      this.pcmBufferedBytes += chunk.length;
      if (!this.decoderPaused && this.pcmBufferedBytes >= HIGH_WATER_BYTES) {
        this.decoderPaused = true;
        proc.stdout.pause();
      }
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      const msg = chunk.toString('utf-8').trim();
      if (msg) {
        stderrLines.push(msg);
        if (stderrLines.length > 6) stderrLines.shift();
        this.logger.debug('ffmpeg/Decoder', msg);
      }
    });

    proc.on('error', (err) => {
      if (this.decoder !== proc) return;
      this.logger.error('Audio/Continuous', `Decoder-Fehler: ${err.message}`);
      this.decoderEnded = true;
    });

    proc.on('close', (code) => {
      if (this.decoder !== proc) return;
      this.decoder = null;

      // If ffmpeg failed quickly before producing audio (e.g. HTTP 403 / SABR / manifest issue),
      // automatically retry via yt-dlp stdout pipe into ffmpeg!
      const failedEarly = (code !== 0 || this.decoderBytesProduced < PCM_BYTES_PER_SECOND) &&
        this.decoderBytesProduced < PCM_BYTES_PER_SECOND * 2;

      if (failedEarly && this.currentVideoId === track.videoId && this.mixerState !== 'idle') {
        const reason = stderrLines.join(' | ') || `Exit-Code ${code}`;
        this.logger.warn(
          'Audio/Continuous',
          `Direkt-Stream für "${track.title}" fehlgeschlagen (${reason}) — wechsle automatisch auf yt-dlp-Pipe-Fallback`,
        );
        this.ytdlp.invalidateTrack(track.videoId);
        this.spawnYtDlpPipeDecoder(track, startSeconds);
        return;
      }

      this.decoderEnded = true;
      this.logger.debug('Audio/Continuous', `Decoder beendet (Code ${code}) für ${track.videoId}`);
    });
  }

  private spawnYtDlpPipeDecoder(track: ResolvedTrack, startSeconds: number): void {
    const ytdlpBin = this.ytdlp.getBinaryPath();
    const ytdlpArgs = this.ytdlp.buildDownloadPipeArgs(track.videoId);

    const ffmpegArgs: string[] = [
      '-hide_banner',
      '-loglevel',
      'warning',
      '-i',
      'pipe:0',
    ];
    if (startSeconds > 0.5) {
      ffmpegArgs.push('-ss', startSeconds.toFixed(2));
    }
    ffmpegArgs.push(
      '-vn',
      '-f',
      's16le',
      '-ar',
      String(PCM_SAMPLE_RATE),
      '-ac',
      String(PCM_CHANNELS),
      'pipe:1',
    );

    this.logger.info(
      'Audio/Continuous',
      `Starte yt-dlp-Pipe-Fallback für "${track.title}" ab ${startSeconds.toFixed(1)}s`,
    );

    const feeder = spawn(ytdlpBin, ytdlpArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
    const proc = spawn('ffmpeg', ffmpegArgs, { stdio: ['pipe', 'pipe', 'pipe'] });

    this.ytdlpFeeder = feeder;
    this.decoder = proc;
    this.decoderPaused = false;
    const stderrLines: string[] = [];

    feeder.stdout.pipe(proc.stdin);

    proc.stdin.on('error', () => {
      // ignore EPIPE when decoder is killed on skip/stop
    });

    feeder.stderr.on('data', (chunk: Buffer) => {
      const msg = chunk.toString('utf-8').trim();
      if (msg) {
        stderrLines.push(`yt-dlp: ${msg}`);
        if (stderrLines.length > 6) stderrLines.shift();
        this.logger.debug('yt-dlp/Pipe', msg);
      }
    });

    feeder.on('error', (err) => {
      if (this.ytdlpFeeder !== feeder) return;
      this.logger.error('Audio/Continuous', `yt-dlp-Pipe-Fehler: ${err.message}`);
    });

    feeder.on('close', () => {
      if (this.ytdlpFeeder === feeder) {
        this.ytdlpFeeder = null;
      }
    });

    proc.stdout.on('data', (chunk: Buffer) => {
      if (this.decoder !== proc) return;
      this.decoderBytesProduced += chunk.length;
      this.pcmChunks.push(chunk);
      this.pcmBufferedBytes += chunk.length;
      if (!this.decoderPaused && this.pcmBufferedBytes >= HIGH_WATER_BYTES) {
        this.decoderPaused = true;
        proc.stdout.pause();
      }
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      const msg = chunk.toString('utf-8').trim();
      if (msg) {
        stderrLines.push(`ffmpeg: ${msg}`);
        if (stderrLines.length > 6) stderrLines.shift();
        this.logger.debug('ffmpeg/PipeDecoder', msg);
      }
    });

    proc.on('error', (err) => {
      if (this.decoder !== proc) return;
      this.logger.error('Audio/Continuous', `Pipe-Decoder-Fehler: ${err.message}`);
      this.decoderEnded = true;
    });

    proc.on('close', (code) => {
      if (this.decoder !== proc) return;
      this.decoder = null;
      if (this.ytdlpFeeder === feeder) {
        try {
          feeder.kill('SIGKILL');
        } catch {
          // ignore
        }
        this.ytdlpFeeder = null;
      }
      if (code !== 0 && this.decoderBytesProduced < PCM_BYTES_PER_SECOND) {
        this.logger.error(
          'Audio/Continuous',
          `yt-dlp-Pipe-Fallback für "${track.title}" fehlgeschlagen (Code ${code}): ${stderrLines.join(' | ')}`,
        );
      }
      this.decoderEnded = true;
      this.logger.debug('Audio/Continuous', `Pipe-Decoder beendet (Code ${code}) für ${track.videoId}`);
    });
  }

  pause(): void {
    if (this.mixerState === 'playing') {
      this.mixerState = 'paused';
      if (this.decoder?.stdout && !this.decoderPaused) {
        this.decoderPaused = true;
        this.decoder.stdout.pause();
      }
      this.logger.info('Audio/Continuous', 'Pausiert — sende Stille (Zero-PCM) zur Verbindungserhaltung');
      this.resetIdleTimer();
    }
  }

  resume(): void {
    if (this.mixerState === 'paused') {
      this.clearIdleTimer();
      this.mixerState = 'playing';
      if (this.decoder?.stdout && this.decoderPaused && this.pcmBufferedBytes < HIGH_WATER_BYTES) {
        this.decoderPaused = false;
        this.decoder.stdout.resume();
      }
      this.logger.info('Audio/Continuous', 'Wiedergabe fortgesetzt');
    }
  }

  /**
   * Stops current track playback and feeds silence until idle timeout expires.
   */
  stopTrack(): void {
    this.killDecoder();
    this.clearPcmBuffer();
    this.currentVideoId = null;
    this.mixerState = 'idle';
    if (this.streamActive) {
      this.resetIdleTimer();
    }
  }

  /**
   * Completely shuts down decoder, encoder, pacer, and HTTP client connection.
   */
  shutdownStream(): void {
    this.clearIdleTimer();
    this.clearClientDisconnectTimer();
    this.stopPacer();
    this.killDecoder();
    this.clearPcmBuffer();
    this.killEncoderAndClient();
    this.currentVideoId = null;
    this.mixerState = 'idle';
    this.streamActive = false;
  }

  handleRequest(req: Request, res: Response): void {
    const profile = getCodecProfile(this.codec);
    res.setHeader('Content-Type', profile.mimeType);
    res.setHeader('Cache-Control', 'no-store, no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('icy-name', 'ytm-heos-bridge');

    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }

    this.logger.info(
      'Audio/Continuous',
      `HEOS-Client verbunden (${req.ip ?? 'unbekannt'}) → Continuous-Stream (${profile.codec})`,
    );

    this.clearClientDisconnectTimer();

    // Replace any previous encoder/client cleanly
    this.killEncoderAndClient();

    this.streamActive = true;
    this.clientRes = res;
    this.startPacer();

    const encoderArgs = [
      '-hide_banner',
      '-loglevel',
      'warning',
      '-f',
      's16le',
      '-ar',
      String(PCM_SAMPLE_RATE),
      '-ac',
      String(PCM_CHANNELS),
      '-i',
      'pipe:0',
      '-threads',
      '1',
      ...profile.ffmpegArgs,
      'pipe:1',
    ];

    const encoder = spawn('ffmpeg', encoderArgs, { stdio: ['pipe', 'pipe', 'pipe'] });
    this.encoder = encoder;
    const encoderStderr: string[] = [];

    res.status(200);
    encoder.stdout.pipe(res);

    encoder.stdin.on('error', (err) => {
      this.logger.debug('ffmpeg/Encoder', `stdin-Fehler: ${err.message}`);
    });

    encoder.stderr.on('data', (chunk: Buffer) => {
      const msg = chunk.toString('utf-8').trim();
      if (msg) {
        encoderStderr.push(msg);
        if (encoderStderr.length > 6) encoderStderr.shift();
        this.logger.debug('ffmpeg/Encoder', msg);
      }
    });

    encoder.on('error', (err) => {
      this.logger.error('Audio/Continuous', `Encoder-Fehler: ${err.message}`);
      if (this.encoder === encoder) {
        this.killEncoderAndClient();
      }
    });

    encoder.on('close', (code) => {
      if (code !== 0 && code !== null && this.encoder === encoder) {
        this.logger.error(
          'Audio/Continuous',
          `Encoder unerwartet beendet (Code ${code}): ${encoderStderr.join(' | ')}`,
        );
      } else {
        this.logger.debug('Audio/Continuous', `Encoder beendet (Code ${code})`);
      }
      if (this.encoder === encoder) {
        this.encoder = null;
      }
    });

    req.on('close', () => {
      this.logger.info('Audio/Continuous', 'HEOS-Client hat den Continuous-Stream getrennt');
      if (this.clientRes === res) {
        const wasPlaying = this.mixerState === 'playing';
        this.killEncoderAndClient();
        if (wasPlaying) {
          this.scheduleClientDisconnectCheck();
        }
      }
    });

    if (this.mixerState !== 'playing') {
      this.resetIdleTimer();
    }
  }

  private startPacer(): void {
    if (this.pacerTimer) return;
    this.nextTickNs = process.hrtime.bigint();
    const tickNs = BigInt(PCM_TICK_MS) * 1_000_000n;

    const scheduleNext = () => {
      if (!this.streamActive) {
        this.pacerTimer = null;
        return;
      }
      const now = process.hrtime.bigint();
      let iterations = 0;
      while (now >= this.nextTickNs && iterations < 3) {
        this.pumpPcmChunk();
        this.nextTickNs += tickNs;
        iterations += 1;
      }
      if (now > this.nextTickNs + tickNs * 5n) {
        this.nextTickNs = now + tickNs;
      }
      const delayMs = Math.max(1, Number((this.nextTickNs - process.hrtime.bigint()) / 1_000_000n));
      this.pacerTimer = setTimeout(scheduleNext, delayMs);
    };

    this.pacerTimer = setTimeout(scheduleNext, PCM_TICK_MS);
  }

  private stopPacer(): void {
    if (this.pacerTimer) {
      clearTimeout(this.pacerTimer);
      this.pacerTimer = null;
    }
  }

  private pumpPcmChunk(): void {
    const chunk = this.takeNextChunk();
    if (this.encoder && this.encoder.stdin.writable && !this.encoder.stdin.destroyed) {
      this.encoder.stdin.write(chunk);
    }
  }

  private takeNextChunk(): Buffer {
    if (this.mixerState !== 'playing') {
      return SILENCE_CHUNK;
    }

    if (this.pcmBufferedBytes >= PCM_CHUNK_BYTES) {
      const out = this.shiftPcmBytes(PCM_CHUNK_BYTES);
      if (this.decoder?.stdout && this.decoderPaused && this.pcmBufferedBytes <= LOW_WATER_BYTES) {
        this.decoderPaused = false;
        this.decoder.stdout.resume();
      }
      return out;
    }

    if (this.decoderEnded) {
      let out: Buffer = SILENCE_CHUNK;
      if (this.pcmBufferedBytes > 0) {
        const remaining = this.shiftPcmBytes(this.pcmBufferedBytes);
        const padded = Buffer.alloc(PCM_CHUNK_BYTES);
        remaining.copy(padded, 0);
        out = padded;
      }

      if (!this.trackEndNotified && this.currentVideoId) {
        const finishedVideoId = this.currentVideoId;
        this.trackEndNotified = true;
        this.mixerState = 'idle';
        this.resetIdleTimer();
        this.logger.info('Audio/Continuous', `Track-PCM vollständig ausgespielt: ${finishedVideoId}`);
        this.emit('trackEnded', finishedVideoId);
      }

      return out;
    }

    // Still buffering initial PCM from decoder — send silence smoothly
    return SILENCE_CHUNK;
  }

  private shiftPcmBytes(count: number): Buffer {
    const out = Buffer.allocUnsafe(count);
    let offset = 0;
    while (offset < count && this.pcmChunks.length > 0) {
      const head = this.pcmChunks[0];
      const needed = count - offset;
      if (head.length <= needed) {
        head.copy(out, offset);
        offset += head.length;
        this.pcmChunks.shift();
      } else {
        head.copy(out, offset, 0, needed);
        this.pcmChunks[0] = head.subarray(needed);
        offset += needed;
      }
    }
    this.pcmBufferedBytes = Math.max(0, this.pcmBufferedBytes - offset);
    return out;
  }

  private clearPcmBuffer(): void {
    this.pcmChunks = [];
    this.pcmBufferedBytes = 0;
  }

  private killDecoder(): void {
    if (this.ytdlpFeeder) {
      try {
        this.ytdlpFeeder.kill('SIGKILL');
      } catch {
        // ignore
      }
      this.ytdlpFeeder = null;
    }
    if (this.decoder) {
      try {
        this.decoder.kill('SIGKILL');
      } catch {
        // ignore
      }
      this.decoder = null;
    }
  }

  private killEncoderAndClient(): void {
    if (this.encoder) {
      try {
        this.encoder.stdin.end();
      } catch {
        // ignore
      }
      try {
        this.encoder.kill('SIGKILL');
      } catch {
        // ignore
      }
      this.encoder = null;
    }
    if (this.clientRes && !this.clientRes.writableEnded) {
      try {
        this.clientRes.end();
      } catch {
        // ignore
      }
    }
    this.clientRes = null;
  }

  private resetIdleTimer(): void {
    this.clearIdleTimer();
    if (!this.streamActive || this.idleTimeoutMinutes <= 0) {
      return;
    }
    const ms = this.idleTimeoutMinutes * 60 * 1000;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (this.mixerState !== 'playing' && this.streamActive) {
        this.logger.info(
          'Audio/Continuous',
          `Idle-Timeout (${this.idleTimeoutMinutes} Min.) erreicht — beende Stream für Receiver-Standby`,
        );
        this.shutdownStream();
        this.emit('idleTimeout');
      }
    }, ms);
  }

  private clearIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private scheduleClientDisconnectCheck(): void {
    this.clearClientDisconnectTimer();
    this.clientDisconnectTimer = setTimeout(() => {
      this.clientDisconnectTimer = null;
      if (!this.hasConnectedClient() && this.mixerState === 'playing') {
        this.logger.info(
          'Audio/Continuous',
          'HEOS-Client nicht wiederverbunden — beende Decoder und melde Pause an YouTube Music',
        );
        this.shutdownStream();
        this.emit('clientDisconnected');
      }
    }, 2500);
  }

  private clearClientDisconnectTimer(): void {
    if (this.clientDisconnectTimer) {
      clearTimeout(this.clientDisconnectTimer);
      this.clientDisconnectTimer = null;
    }
  }
}
