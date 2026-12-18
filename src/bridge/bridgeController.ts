import { EventEmitter } from 'events';
import { AudioPipeline } from '../audio/pipeline.js';
import { BridgePlayer, type NowPlayingInfo } from '../cast/bridgePlayer.js';
import { CastManager, type CastStatusInfo } from '../cast/castManager.js';
import {
  type BridgeConfig,
  ConfigStore,
  detectLocalIps,
} from '../config/configStore.js';
import { HeosClient } from '../heos/client.js';
import { discoverHeosDevices } from '../heos/discovery.js';
import type {
  HeosConnectionStatus,
  HeosDiscoveredDevice,
  HeosPlayer,
  HeosStateEvent,
  HeosVolumeState,
} from '../heos/types.js';
import type { AppLogger } from '../logger/logger.js';

export interface BridgeStatusSnapshot {
  timestamp: string;
  heos: {
    status: HeosConnectionStatus;
    host: string;
    port: number;
    playerPid: number | null;
    playerName: string;
    lastError: string | null;
    players: HeosPlayer[];
  };
  cast: CastStatusInfo;
  nowPlaying: NowPlayingInfo | null;
  volume: {
    level: number;
    muted: boolean;
  };
  audio: {
    mode: 'continuous' | 'standard';
    codec: 'flac' | 'mp3' | 'aac';
    prefetchNext: boolean;
    continuousClientConnected: boolean;
  };
  network: {
    httpPort: number;
    publicHostIp: string;
    resolvedHostIp: string;
    detectedIps: string[];
  };
  cookies: {
    present: boolean;
    size: number;
    updatedAt: string | null;
  };
}

export class BridgeController extends EventEmitter {
  readonly configStore: ConfigStore;
  readonly logger: AppLogger;
  readonly heosClient: HeosClient;
  readonly audioPipeline: AudioPipeline;
  readonly player: BridgePlayer;
  readonly castManager: CastManager;

  private heosPlayers: HeosPlayer[] = [];

  constructor(configStore: ConfigStore, logger: AppLogger) {
    super();
    this.configStore = configStore;
    this.logger = logger;
    this.heosClient = new HeosClient(logger);
    this.audioPipeline = new AudioPipeline(configStore, logger);
    this.player = new BridgePlayer(configStore, this.heosClient, this.audioPipeline, logger);
    this.castManager = new CastManager(configStore, this.player, logger);

    this.wireEvents();
  }

  private wireEvents(): void {
    this.heosClient.on('status', () => this.broadcastStatus());

    this.heosClient.on('connected', () => {
      void this.onHeosConnected();
    });

    this.heosClient.on('volumeChanged', (ev: HeosVolumeState) => {
      const cfg = this.configStore.get();
      if (cfg.heos.playerPid === ev.pid) {
        void this.player.syncVolumeFromHeos(ev.level, ev.muted, true);
      }
    });

    this.heosClient.on('stateChanged', (ev: HeosStateEvent) => {
      const cfg = this.configStore.get();
      if (cfg.heos.playerPid === ev.pid) {
        void this.player.handleExternalHeosStateChange(ev.state);
      }
    });

    this.heosClient.on('playersChanged', () => {
      void this.refreshHeosPlayers();
    });

    this.player.on('bridgeUpdate', () => this.broadcastStatus());
    this.player.on('state', () => this.broadcastStatus());
    this.castManager.on('change', () => this.broadcastStatus());
  }

  private async onHeosConnected(): Promise<void> {
    await this.refreshHeosPlayers();
    const cfg = this.configStore.get();

    // Auto-select single player if none configured yet
    if (cfg.heos.playerPid === null && this.heosPlayers.length === 1) {
      const p = this.heosPlayers[0];
      this.logger.info('HEOS', `Einzelner Player automatisch ausgewählt: ${p.name} (PID ${p.pid})`);
      this.configStore.update({
        heos: { playerPid: p.pid, playerName: p.name },
      });
    }

    const activePid = this.configStore.get().heos.playerPid;
    if (activePid !== null) {
      try {
        const [vol, muted] = await Promise.all([
          this.heosClient.getVolume(activePid),
          this.heosClient.getMute(activePid),
        ]);
        await this.player.syncVolumeFromHeos(vol, muted, false);
      } catch (err) {
        this.logger.debug('HEOS', `Initiale Lautstärke konnte nicht gelesen werden: ${(err as Error).message}`);
      }
    }

    this.broadcastStatus();
  }

  async start(): Promise<void> {
    const cfg = this.configStore.get();
    this.logger.setLevel(cfg.logging.level);

    if (cfg.heos.host) {
      void this.heosClient.connect(cfg.heos.host, cfg.heos.port);
    }

    await this.castManager.start();
    this.broadcastStatus();
  }

  async shutdown(): Promise<void> {
    this.logger.info('Bridge', 'Fahre ytm-heos-bridge herunter...');
    try {
      await this.castManager.stop();
    } catch {
      // ignore
    }

    this.audioPipeline.shutdown();

    const cfg = this.configStore.get();
    if (cfg.heos.playerPid !== null && this.heosClient.isConnected()) {
      try {
        await this.heosClient.setPlayState(cfg.heos.playerPid, 'stop');
      } catch {
        // ignore
      }
    }
    this.heosClient.disconnect();
  }

  getStatusSnapshot(): BridgeStatusSnapshot {
    const cfg = this.configStore.get();
    const heosStatus = this.heosClient.getStatus();
    return {
      timestamp: new Date().toISOString(),
      heos: {
        status: heosStatus.status,
        host: cfg.heos.host,
        port: cfg.heos.port,
        playerPid: cfg.heos.playerPid,
        playerName: cfg.heos.playerName,
        lastError: heosStatus.lastError,
        players: this.heosPlayers,
      },
      cast: this.castManager.getStatus(),
      nowPlaying: this.player.getNowPlaying(),
      volume: this.player.getCachedVolume(),
      audio: {
        mode: cfg.audio.mode,
        codec: cfg.audio.codec,
        prefetchNext: cfg.audio.prefetchNext,
        continuousClientConnected: this.audioPipeline.isContinuousConnected(),
      },
      network: {
        httpPort: cfg.network.httpPort,
        publicHostIp: cfg.network.publicHostIp,
        resolvedHostIp: this.configStore.resolvePublicHostIp(),
        detectedIps: detectLocalIps(),
      },
      cookies: this.configStore.getCookiesMeta(),
    };
  }

  broadcastStatus(): void {
    this.emit('status', this.getStatusSnapshot());
  }

  async updateConfig(patch: Partial<Record<string, unknown>>): Promise<BridgeConfig> {
    const previous = this.configStore.get();
    const current = this.configStore.update(patch);

    if (previous.logging.level !== current.logging.level) {
      this.logger.setLevel(current.logging.level);
      this.logger.info('Config', `Log-Level geändert auf ${current.logging.level}`);
    }

    this.audioPipeline.applyConfig();

    // If audio mode or codec changed during playback, cleanly reset continuous stream
    if (previous.audio.mode !== current.audio.mode || previous.audio.codec !== current.audio.codec) {
      this.logger.info(
        'Config',
        `Audio-Konfiguration geändert: Modus=${current.audio.mode}, Codec=${current.audio.codec}`,
      );
      this.audioPipeline.shutdown();
    }

    // Reconnect HEOS if host or port changed
    if (previous.heos.host !== current.heos.host || previous.heos.port !== current.heos.port) {
      this.heosPlayers = [];
      if (current.heos.host) {
        await this.heosClient.connect(current.heos.host, current.heos.port);
      } else {
        this.heosClient.disconnect();
      }
    }

    // Restart Cast Receiver if deviceName, dialPort, autoplay, or publicHostIp changed
    if (
      previous.cast.deviceName !== current.cast.deviceName ||
      previous.cast.dialPort !== current.cast.dialPort ||
      previous.cast.enableAutoplayOnConnect !== current.cast.enableAutoplayOnConnect ||
      previous.network.publicHostIp !== current.network.publicHostIp
    ) {
      await this.castManager.restart();
    }

    this.broadcastStatus();
    return current;
  }

  async discoverHeos(): Promise<HeosDiscoveredDevice[]> {
    return discoverHeosDevices(this.logger, 3000);
  }

  async refreshHeosPlayers(): Promise<HeosPlayer[]> {
    if (!this.heosClient.isConnected()) {
      this.heosPlayers = [];
      return [];
    }
    try {
      this.heosPlayers = await this.heosClient.getPlayers();
      this.logger.info('HEOS', `${this.heosPlayers.length} HEOS-Player gefunden`);
      this.broadcastStatus();
      return this.heosPlayers;
    } catch (err) {
      this.logger.warn('HEOS', `Player-Liste konnte nicht geladen werden: ${(err as Error).message}`);
      return this.heosPlayers;
    }
  }

  async controlPlayPause(): Promise<void> {
    const np = this.player.getNowPlaying();
    if (!np) return;
    if (np.state === 'playing') {
      await this.player.pause();
    } else if (np.state === 'paused') {
      await this.player.resume();
    }
  }

  async controlStop(): Promise<void> {
    await this.player.stop();
    this.audioPipeline.shutdown();
    const cfg = this.configStore.get();
    if (cfg.heos.playerPid !== null && this.heosClient.isConnected()) {
      try {
        await this.heosClient.setPlayState(cfg.heos.playerPid, 'stop');
      } catch {
        // ignore
      }
    }
    this.broadcastStatus();
  }

  async controlNext(): Promise<void> {
    await this.player.next();
  }

  async controlPrevious(): Promise<void> {
    await this.player.previous();
  }

  async controlSeek(position: number): Promise<void> {
    await this.player.seek(position);
  }

  async controlVolume(level?: number, muted?: boolean): Promise<void> {
    const current = this.player.getCachedVolume();
    await this.player.setVolume({
      level: typeof level === 'number' ? level : current.level,
      muted: typeof muted === 'boolean' ? muted : current.muted,
    });
  }
}
