import { EventEmitter } from 'events';
import YouTubeCastReceiver, {
  type PairingCodeRequestService,
  type Sender,
  type YouTubeCastReceiverStatus,
} from 'yt-cast-receiver';
import type { ConfigStore } from '../config/configStore.js';
import type { AppLogger } from '../logger/logger.js';
import type { BridgePlayer } from './bridgePlayer.js';
import { FileCastDataStore } from './castDataStore.js';

export interface CastSenderInfo {
  id: string;
  name: string;
  app: string | null;
  userName?: string;
  userThumbnail?: string;
}

export interface CastStatusInfo {
  status: YouTubeCastReceiverStatus;
  deviceName: string;
  dialPort: number;
  pairingCode: string | null;
  pairingCodeUpdatedAt: string | null;
  pairingCodeLoading: boolean;
  connectedSenders: CastSenderInfo[];
  lastError: string | null;
}

function formatPairingCode(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9, 12)}`;
  }
  return raw;
}

export class CastManager extends EventEmitter {
  private readonly configStore: ConfigStore;
  private readonly player: BridgePlayer;
  private readonly logger: AppLogger;
  private readonly dataStore: FileCastDataStore;

  private receiver: YouTubeCastReceiver | null = null;
  private pairingService: PairingCodeRequestService | null = null;
  private pairingCode: string | null = null;
  private pairingCodeUpdatedAt: string | null = null;
  private pairingCodeLoading = false;
  private lastError: string | null = null;

  constructor(configStore: ConfigStore, player: BridgePlayer, logger: AppLogger) {
    super();
    this.configStore = configStore;
    this.player = player;
    this.logger = logger;
    this.dataStore = new FileCastDataStore(configStore.getDataDir());
  }

  getStatus(): CastStatusInfo {
    const cfg = this.configStore.get();
    const senders: CastSenderInfo[] = (this.receiver?.getConnectedSenders() ?? []).map((s: Sender) => ({
      id: s.id,
      name: s.name,
      app: s.app,
      userName: s.user?.name,
      userThumbnail: s.user?.thumbnail,
    }));

    return {
      status: this.receiver?.status ?? 'stopped',
      deviceName: cfg.cast.deviceName,
      dialPort: cfg.cast.dialPort,
      pairingCode: this.pairingCode,
      pairingCodeUpdatedAt: this.pairingCodeUpdatedAt,
      pairingCodeLoading: this.pairingCodeLoading,
      connectedSenders: senders,
      lastError: this.lastError,
    };
  }

  async start(): Promise<void> {
    await this.stop();

    const cfg = this.configStore.get();
    this.lastError = null;
    this.logger.info(
      'Cast',
      `Starte YouTube Cast Receiver "${cfg.cast.deviceName}" (DIAL Port ${cfg.cast.dialPort})...`,
    );

    const bindAddress = cfg.network.publicHostIp || undefined;

    const receiver = new YouTubeCastReceiver(this.player, {
      device: {
        name: cfg.cast.deviceName,
        screenName: cfg.cast.deviceName,
        brand: 'Denon',
        model: 'HEOS Bridge',
      },
      dial: {
        port: cfg.cast.dialPort,
        ...(bindAddress ? { bindToAddresses: [bindAddress] } : {}),
      },
      app: {
        enableAutoplayOnConnect: cfg.cast.enableAutoplayOnConnect,
      },
      dataStore: this.dataStore,
      logger: this.logger.createYtCastLogger(),
      logLevel: cfg.logging.level,
    });

    this.receiver = receiver;

    receiver.on('senderConnect', (sender) => {
      this.logger.info('Cast', `Sender verbunden: ${sender.name} (${sender.app ?? 'YouTube'})`);
      this.emit('change');
    });

    receiver.on('senderDisconnect', (sender, implicit) => {
      this.logger.info(
        'Cast',
        `Sender getrennt: ${sender.name}${implicit ? ' (implizit)' : ''}`,
      );
      this.emit('change');
    });

    receiver.on('error', (err) => {
      this.lastError = err.message;
      this.logger.error('Cast', `Receiver-Fehler: ${err.message}`);
      this.emit('change');
    });

    receiver.on('terminate', (err) => {
      this.lastError = err.message;
      this.logger.error('Cast', `Receiver beendet aufgrund eines Fehlers: ${err.message}`);
      this.emit('change');
    });

    try {
      await receiver.start();
      this.logger.info('Cast', `YouTube Cast Receiver "${cfg.cast.deviceName}" aktiv`);
      this.startPairingCodeService();
      this.emit('change');
    } catch (err) {
      this.lastError = (err as Error).message;
      this.logger.error('Cast', `Start fehlgeschlagen: ${this.lastError}`);
      this.emit('change');
    }
  }

  async stop(): Promise<void> {
    if (this.pairingService) {
      try {
        this.pairingService.stop();
        this.pairingService.removeAllListeners();
      } catch {
        // ignore
      }
      this.pairingService = null;
    }

    if (this.receiver) {
      try {
        await this.receiver.stop();
      } catch (err) {
        this.logger.debug('Cast', `Fehler beim Stoppen: ${(err as Error).message}`);
      }
      this.receiver.removeAllListeners();
      this.receiver = null;
    }

    this.pairingCode = null;
    this.pairingCodeUpdatedAt = null;
    this.pairingCodeLoading = false;
    this.emit('change');
  }

  async restart(): Promise<void> {
    await this.start();
  }

  regeneratePairingCode(): void {
    if (!this.receiver || this.receiver.status !== 'running') {
      this.logger.warn('Cast', 'TV-Kopplungscode kann nicht generiert werden: Receiver läuft nicht');
      return;
    }
    this.startPairingCodeService();
  }

  private startPairingCodeService(): void {
    if (!this.receiver) return;

    if (this.pairingService) {
      try {
        this.pairingService.stop();
        this.pairingService.removeAllListeners();
      } catch {
        // ignore
      }
    }

    const service = this.receiver.getPairingCodeRequestService();
    this.pairingService = service;

    service.on('request', () => {
      this.pairingCodeLoading = true;
      this.emit('change');
    });

    service.on('response', (code: string) => {
      this.pairingCode = formatPairingCode(code);
      this.pairingCodeUpdatedAt = new Date().toISOString();
      this.pairingCodeLoading = false;
      this.logger.info('Cast', `Neuer TV-Kopplungscode: ${this.pairingCode}`);
      this.emit('change');
    });

    service.on('error', (err: Error) => {
      this.pairingCodeLoading = false;
      this.logger.warn('Cast', `TV-Code-Abruf fehlgeschlagen: ${err.message}`);
      this.emit('change');
    });

    service.start();
  }
}
