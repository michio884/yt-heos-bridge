import { Player, PLAYER_STATUSES, type Video, type Volume } from 'yt-cast-receiver';
import type { AudioPipeline } from '../audio/pipeline.js';
import type { ResolvedTrack } from '../audio/ytdlp.js';
import type { ConfigStore } from '../config/configStore.js';
import type { HeosClient } from '../heos/client.js';
import type { HeosPlayState } from '../heos/types.js';
import type { AppLogger } from '../logger/logger.js';

export interface NowPlayingInfo {
  videoId: string;
  title: string;
  artist: string;
  album: string;
  thumbnail: string;
  duration: number;
  position: number;
  state: 'idle' | 'loading' | 'playing' | 'paused' | 'stopped';
  mode: 'continuous' | 'standard';
  codec: 'flac' | 'mp3' | 'aac';
}

export class BridgePlayer extends Player {
  private readonly configStore: ConfigStore;
  private readonly heosClient: HeosClient;
  private readonly audioPipeline: AudioPipeline;
  private readonly appLogger: AppLogger;

  private currentTrack: ResolvedTrack | null = null;
  private playState: 'idle' | 'loading' | 'playing' | 'paused' | 'stopped' = 'idle';
  private positionBase = 0;
  private playStartedAtMs: number | null = null;
  private cachedVolume: Volume = { level: 35, muted: false };
  private playRequestSeq = 0;
  private lastHeosVolumeWriteAt = 0;
  private lastPlayStreamSentAt = 0;
  private lastOwnStateWriteAt = 0;

  constructor(
    configStore: ConfigStore,
    heosClient: HeosClient,
    audioPipeline: AudioPipeline,
    appLogger: AppLogger,
  ) {
    super();
    this.configStore = configStore;
    this.heosClient = heosClient;
    this.audioPipeline = audioPipeline;
    this.appLogger = appLogger;

    this.audioPipeline.on('trackEnded', (videoId: string) => {
      void this.handleTrackEnded(videoId);
    });

    this.audioPipeline.on('idleTimeout', () => {
      void this.handleIdleTimeout();
    });

    this.audioPipeline.on('clientDisconnected', () => {
      void this.handleStreamClientDisconnected();
    });

    // Trigger pre-fetch when queue updates
    const triggerPrefetch = () => this.prefetchNextIfEnabled();
    this.queue.on('playlistSet', triggerPrefetch);
    this.queue.on('playlistAdded', triggerPrefetch);
    this.queue.on('playlistUpdated', triggerPrefetch);
    this.queue.on('videoAdded', triggerPrefetch);
  }

  getNowPlaying(): NowPlayingInfo | null {
    if (!this.currentTrack) return null;
    const cfg = this.configStore.get();
    return {
      videoId: this.currentTrack.videoId,
      title: this.currentTrack.title,
      artist: this.currentTrack.artist,
      album: this.currentTrack.album,
      thumbnail: this.currentTrack.thumbnail,
      duration: this.currentTrack.duration,
      position: this.computePositionSeconds(),
      state: this.playState,
      mode: cfg.audio.mode,
      codec: cfg.audio.codec,
    };
  }

  getCachedVolume(): Volume {
    return { ...this.cachedVolume };
  }

  private computePositionSeconds(): number {
    let pos = this.positionBase;
    if (this.playState === 'playing' && this.playStartedAtMs !== null) {
      pos += (Date.now() - this.playStartedAtMs) / 1000;
    }
    if (this.currentTrack && this.currentTrack.duration > 0) {
      pos = Math.min(pos, this.currentTrack.duration);
    }
    return Math.max(0, Math.floor(pos * 10) / 10);
  }

  private emitUpdate(): void {
    this.emit('bridgeUpdate');
  }

  private requireHeosTarget(): number | null {
    const cfg = this.configStore.get();
    if (!this.heosClient.isConnected()) {
      this.appLogger.warn('Player', 'HEOS-Receiver ist nicht verbunden — Wiedergabe nicht möglich.');
      return null;
    }
    if (cfg.heos.playerPid === null) {
      this.appLogger.warn('Player', 'Kein HEOS-Player (PID) in der Konfiguration ausgewählt.');
      return null;
    }
    return cfg.heos.playerPid;
  }

  private prefetchNextIfEnabled(): void {
    const cfg = this.configStore.get();
    if (!cfg.audio.prefetchNext) return;
    const qState = this.queue.getState();
    const nextVideo = qState.next ?? qState.autoplay;
    if (nextVideo?.id && nextVideo.id !== this.currentTrack?.videoId) {
      this.audioPipeline.ytdlp.prefetch(nextVideo.id);
    }
  }

  protected async doPlay(video: Video, position: number): Promise<boolean> {
    const reqId = ++this.playRequestSeq;
    const pid = this.requireHeosTarget();
    if (pid === null) {
      return false;
    }

    this.playState = 'loading';
    this.positionBase = Math.max(0, position || 0);
    this.playStartedAtMs = null;
    this.emitUpdate();

    try {
      const resolved = await this.audioPipeline.ytdlp.resolveTrack(video.id);
      if (reqId !== this.playRequestSeq) {
        this.appLogger.debug('Player', `Veraltete Play-Anfrage für ${video.id} verworfen`);
        return false;
      }

      this.currentTrack = resolved;
      const startPos = Math.max(0, position || 0);
      const { streamUrl } = this.audioPipeline.startTrack(resolved, startPos);

      if (streamUrl) {
        this.lastPlayStreamSentAt = Date.now();
        await this.heosClient.playStream(pid, streamUrl);
      }

      if (reqId !== this.playRequestSeq) {
        return false;
      }

      this.positionBase = startPos;
      this.playStartedAtMs = Date.now();
      this.playState = 'playing';
      this.emitUpdate();

      // Pre-fetch next track in queue
      this.prefetchNextIfEnabled();
      return true;
    } catch (err) {
      this.appLogger.error('Player', `Fehler bei Wiedergabe von ${video.id}: ${(err as Error).message}`);
      if (reqId === this.playRequestSeq) {
        this.playState = 'stopped';
        this.playStartedAtMs = null;
        this.emitUpdate();
      }
      return false;
    }
  }

  protected async doPause(): Promise<boolean> {
    if (this.playState !== 'playing') {
      return false;
    }

    this.positionBase = this.computePositionSeconds();
    this.playStartedAtMs = null;
    this.playState = 'paused';

    const mode = this.configStore.get().audio.mode;
    if (mode === 'continuous') {
      this.audioPipeline.pause();
    } else {
      const pid = this.configStore.get().heos.playerPid;
      if (pid !== null && this.heosClient.isConnected()) {
        try {
          this.lastOwnStateWriteAt = Date.now();
          await this.heosClient.setPlayState(pid, 'pause');
        } catch (err) {
          this.appLogger.warn('Player', `HEOS Pause fehlgeschlagen: ${(err as Error).message}`);
        }
      }
    }

    this.emitUpdate();
    return true;
  }

  protected async doResume(): Promise<boolean> {
    if (this.playState !== 'paused') {
      return false;
    }

    const mode = this.configStore.get().audio.mode;
    if (mode === 'continuous') {
      if (!this.audioPipeline.isContinuousConnected() && this.currentTrack) {
        // Stream timed out or disconnected during pause — reconnect HEOS seamlessly
        const pid = this.requireHeosTarget();
        if (pid === null) return false;
        // Refresh track URL if older than 30 minutes
        if (Date.now() - this.currentTrack.resolvedAt > 30 * 60 * 1000) {
          this.currentTrack = await this.audioPipeline.ytdlp.resolveTrack(this.currentTrack.videoId, true);
        }
        const { streamUrl } = this.audioPipeline.startTrack(this.currentTrack, this.positionBase);
        if (streamUrl) {
          this.lastPlayStreamSentAt = Date.now();
          await this.heosClient.playStream(pid, streamUrl);
        }
      } else {
        this.audioPipeline.resume();
      }
    } else {
      const pid = this.configStore.get().heos.playerPid;
      if (pid !== null && this.heosClient.isConnected()) {
        try {
          this.lastOwnStateWriteAt = Date.now();
          await this.heosClient.setPlayState(pid, 'play');
        } catch (err) {
          this.appLogger.warn('Player', `HEOS Resume fehlgeschlagen: ${(err as Error).message}`);
        }
      }
    }

    this.playStartedAtMs = Date.now();
    this.playState = 'playing';
    this.emitUpdate();
    return true;
  }

  protected async doStop(): Promise<boolean> {
    this.playRequestSeq += 1;
    this.playState = 'stopped';
    this.positionBase = 0;
    this.playStartedAtMs = null;

    this.audioPipeline.stopTrack();

    const cfg = this.configStore.get();
    if (cfg.audio.mode === 'standard' && cfg.heos.playerPid !== null && this.heosClient.isConnected()) {
      try {
        this.lastOwnStateWriteAt = Date.now();
        await this.heosClient.setPlayState(cfg.heos.playerPid, 'stop');
      } catch (err) {
        this.appLogger.debug('Player', `HEOS Stop fehlgeschlagen: ${(err as Error).message}`);
      }
    }

    this.emitUpdate();
    return true;
  }

  protected async doSeek(position: number): Promise<boolean> {
    if (!this.currentTrack) return false;
    const pid = this.requireHeosTarget();
    if (pid === null) return false;

    const clamped = Math.max(0, Math.min(position, this.currentTrack.duration || position));
    const wasPaused = this.playState === 'paused';

    const { streamUrl } = this.audioPipeline.startTrack(this.currentTrack, clamped);
    if (streamUrl) {
      this.lastPlayStreamSentAt = Date.now();
      await this.heosClient.playStream(pid, streamUrl);
    }

    this.positionBase = clamped;
    if (wasPaused) {
      this.playStartedAtMs = null;
      this.playState = 'paused';
      if (this.configStore.get().audio.mode === 'continuous') {
        this.audioPipeline.pause();
      }
    } else {
      this.playStartedAtMs = Date.now();
      this.playState = 'playing';
    }

    this.emitUpdate();
    return true;
  }

  protected async doSetVolume(volume: Volume): Promise<boolean> {
    const level = Math.max(0, Math.min(100, Math.round(volume.level)));
    const muted = Boolean(volume.muted);
    this.cachedVolume = { level, muted };

    const cfg = this.configStore.get();
    if (cfg.heos.volumeSync && cfg.heos.playerPid !== null && this.heosClient.isConnected()) {
      this.lastHeosVolumeWriteAt = Date.now();
      try {
        await this.heosClient.setVolume(cfg.heos.playerPid, level);
        await this.heosClient.setMute(cfg.heos.playerPid, muted);
      } catch (err) {
        this.appLogger.warn('Player', `HEOS Lautstärke konnte nicht gesetzt werden: ${(err as Error).message}`);
      }
    }

    this.emitUpdate();
    return true;
  }

  protected async doGetVolume(): Promise<Volume> {
    return { ...this.cachedVolume };
  }

  protected async doGetPosition(): Promise<number> {
    return this.computePositionSeconds();
  }

  protected async doGetDuration(): Promise<number> {
    return this.currentTrack?.duration ?? 0;
  }

  async syncVolumeFromHeos(level: number, muted: boolean, fromEvent = false): Promise<void> {
    if (fromEvent && Date.now() - this.lastHeosVolumeWriteAt < 800) {
      // Ignore echo from our own recent volume write
      return;
    }

    const clamped = Math.max(0, Math.min(100, Math.round(level)));
    const changed = this.cachedVolume.level !== clamped || this.cachedVolume.muted !== muted;
    this.cachedVolume = { level: clamped, muted };

    if (changed) {
      this.emitUpdate();
      if (this.configStore.get().heos.volumeSync) {
        try {
          await this.notifyExternalStateChange();
        } catch {
          // ignore if cast receiver not running
        }
      }
    }
  }

  private async handleTrackEnded(videoId: string): Promise<void> {
    if (this.currentTrack?.videoId !== videoId || this.playState !== 'playing') {
      return;
    }

    const qState = this.queue.getState();
    if (qState.next || qState.autoplay) {
      this.appLogger.info('Player', 'Track beendet — starte nächsten Titel aus der Warteschlange');
      const advanced = await this.next();
      if (!advanced) {
        this.playState = 'stopped';
        this.playStartedAtMs = null;
        await this.notifyExternalStateChange(PLAYER_STATUSES.STOPPED);
        this.emitUpdate();
      }
    } else {
      this.appLogger.info('Player', 'Warteschlange vollständig abgespielt');
      this.playState = 'stopped';
      this.playStartedAtMs = null;
      await this.notifyExternalStateChange(PLAYER_STATUSES.STOPPED);
      this.emitUpdate();
    }
  }

  async handleExternalHeosStateChange(state: HeosPlayState): Promise<void> {
    const now = Date.now();
    // Allow 12s grace period after play_stream so Denon AVR can wake up from Standby
    if (now - this.lastPlayStreamSentAt < 12000 || now - this.lastOwnStateWriteAt < 1500) {
      return;
    }

    if ((state === 'stop' || state === 'pause') && this.playState === 'playing') {
      this.appLogger.info(
        'Player',
        `HEOS-Receiver meldet "${state}" (Standby / Quellenwechsel) — pausiere YouTube Music`,
      );
      if (state === 'stop' && this.configStore.get().audio.mode === 'continuous') {
        this.audioPipeline.shutdown();
      }
      await this.pause();
    }
  }

  private async handleStreamClientDisconnected(): Promise<void> {
    if (this.playState !== 'playing') return;
    if (Date.now() - this.lastPlayStreamSentAt < 12000) return;

    this.appLogger.info(
      'Player',
      'HEOS hat die Stream-Verbindung getrennt (Standby / Quellenwechsel) — pausiere YouTube Music',
    );
    await this.pause();
  }

  private async handleIdleTimeout(): Promise<void> {
    const cfg = this.configStore.get();
    if (cfg.heos.playerPid !== null && this.heosClient.isConnected()) {
      try {
        await this.heosClient.setPlayState(cfg.heos.playerPid, 'stop');
      } catch (err) {
        this.appLogger.debug('Player', `HEOS Stop bei Idle-Timeout fehlgeschlagen: ${(err as Error).message}`);
      }
    }
    this.emitUpdate();
  }
}
