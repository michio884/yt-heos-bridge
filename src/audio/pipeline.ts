import { EventEmitter } from 'events';
import { Router } from 'express';
import type { ConfigStore, StreamMode } from '../config/configStore.js';
import type { AppLogger } from '../logger/logger.js';
import { ContinuousStream } from './continuousStream.js';
import { StandardStream } from './standardStream.js';
import { YtDlpService, type ResolvedTrack } from './ytdlp.js';

export class AudioPipeline extends EventEmitter {
  readonly ytdlp: YtDlpService;
  private readonly configStore: ConfigStore;
  private readonly logger: AppLogger;
  private readonly standard: StandardStream;
  private readonly continuous: ContinuousStream;

  constructor(configStore: ConfigStore, logger: AppLogger) {
    super();
    this.configStore = configStore;
    this.logger = logger;
    this.ytdlp = new YtDlpService(configStore, logger);
    this.standard = new StandardStream(logger);
    this.continuous = new ContinuousStream(logger, this.ytdlp);

    const cfg = this.configStore.get();
    this.continuous.configure(cfg.audio.codec, cfg.heos.idleTimeoutMinutes);

    this.standard.on('trackEnded', (videoId: string) => {
      this.emit('trackEnded', videoId);
    });
    this.continuous.on('trackEnded', (videoId: string) => {
      this.emit('trackEnded', videoId);
    });
    this.continuous.on('idleTimeout', () => {
      this.emit('idleTimeout');
    });
    this.continuous.on('clientDisconnected', () => {
      this.emit('clientDisconnected');
    });
  }

  applyConfig(): void {
    const cfg = this.configStore.get();
    this.continuous.configure(cfg.audio.codec, cfg.heos.idleTimeoutMinutes);
  }

  getMode(): StreamMode {
    return this.configStore.get().audio.mode;
  }

  isContinuousConnected(): boolean {
    return this.continuous.hasConnectedClient();
  }

  /**
   * Starts playback of a resolved track and returns the HEOS stream URL if HEOS needs to call play_stream.
   * Returns null for `streamUrl` if Continuous mode is already streaming to HEOS (gapless handoff!).
   */
  startTrack(track: ResolvedTrack, startSeconds = 0): { streamUrl: string | null; mode: StreamMode } {
    const cfg = this.configStore.get();
    const baseUrl = this.configStore.getStreamBaseUrl();

    if (cfg.audio.mode === 'continuous') {
      this.standard.stop();
      this.continuous.configure(cfg.audio.codec, cfg.heos.idleTimeoutMinutes);
      const { path, isNewSession } = this.continuous.ensureStreamPath();
      this.continuous.loadTrack(track, startSeconds);
      return {
        streamUrl: isNewSession ? `${baseUrl}${path}` : null,
        mode: 'continuous',
      };
    }

    this.continuous.shutdownStream();
    const path = this.standard.prepareTrack(track, startSeconds, cfg.audio.codec);
    return {
      streamUrl: `${baseUrl}${path}`,
      mode: 'standard',
    };
  }

  pause(): void {
    if (this.getMode() === 'continuous') {
      this.continuous.pause();
    }
  }

  resume(): void {
    if (this.getMode() === 'continuous') {
      this.continuous.resume();
    }
  }

  stopTrack(): void {
    if (this.getMode() === 'continuous') {
      this.continuous.stopTrack();
    } else {
      this.standard.stop();
    }
  }

  shutdown(): void {
    this.standard.stop();
    this.continuous.shutdownStream();
  }

  createRouter(): Router {
    const router = Router();
    router.all('/track/:token', (req, res) => {
      this.standard.handleRequest(req, res);
    });
    router.all('/live.:ext', (req, res) => {
      this.continuous.handleRequest(req, res);
    });
    return router;
  }
}
