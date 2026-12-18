import fs from 'fs';
import path from 'path';
import os from 'os';
import { EventEmitter } from 'events';
import type { LogLevel } from '../logger/logger.js';

export type StreamMode = 'continuous' | 'standard';
export type AudioCodec = 'flac' | 'mp3' | 'aac';

export interface BridgeConfig {
  heos: {
    host: string;
    port: number;
    playerPid: number | null;
    playerName: string;
    volumeSync: boolean;
    idleTimeoutMinutes: number;
  };
  audio: {
    mode: StreamMode;
    codec: AudioCodec;
    prefetchNext: boolean;
  };
  cast: {
    deviceName: string;
    dialPort: number;
    enableAutoplayOnConnect: boolean;
  };
  network: {
    httpPort: number;
    publicHostIp: string;
  };
  logging: {
    level: LogLevel;
  };
}

export function getDataDir(): string {
  return process.env.DATA_DIR || '/data';
}

export function detectLocalIps(): string[] {
  const interfaces = os.networkInterfaces();
  const ips: string[] = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const iface of entries) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return ips;
}

export function getDefaultConfig(): BridgeConfig {
  const envPort = Number.parseInt(process.env.PORT ?? '9090', 10);
  const envDialPort = Number.parseInt(process.env.DIAL_PORT ?? '8008', 10);
  const envLog = (process.env.LOG_LEVEL ?? 'info').toLowerCase();
  const level: LogLevel =
    envLog === 'debug' || envLog === 'info' || envLog === 'warn' || envLog === 'error'
      ? envLog
      : 'info';

  return {
    heos: {
      host: process.env.HEOS_HOST ?? '',
      port: 1255,
      playerPid: null,
      playerName: '',
      volumeSync: true,
      idleTimeoutMinutes: 5,
    },
    audio: {
      mode: 'continuous',
      codec: 'flac',
      prefetchNext: true,
    },
    cast: {
      deviceName: process.env.CAST_DEVICE_NAME ?? 'Denon HEOS Bridge',
      dialPort: Number.isFinite(envDialPort) ? envDialPort : 8008,
      enableAutoplayOnConnect: true,
    },
    network: {
      httpPort: Number.isFinite(envPort) ? envPort : 9090,
      publicHostIp: process.env.PUBLIC_HOST_IP ?? '',
    },
    logging: {
      level,
    },
  };
}

function deepMergeConfig(base: BridgeConfig, incoming: Partial<Record<string, unknown>>): BridgeConfig {
  const heosIn = (incoming.heos ?? {}) as Partial<BridgeConfig['heos']>;
  const audioIn = (incoming.audio ?? {}) as Partial<BridgeConfig['audio']>;
  const castIn = (incoming.cast ?? {}) as Partial<BridgeConfig['cast']>;
  const netIn = (incoming.network ?? {}) as Partial<BridgeConfig['network']>;
  const logIn = (incoming.logging ?? {}) as Partial<BridgeConfig['logging']>;

  const mode: StreamMode =
    audioIn.mode === 'standard' || audioIn.mode === 'continuous'
      ? audioIn.mode
      : base.audio.mode;

  const codec: AudioCodec =
    audioIn.codec === 'flac' || audioIn.codec === 'mp3' || audioIn.codec === 'aac'
      ? audioIn.codec
      : base.audio.codec;

  const logLevel: LogLevel =
    logIn.level === 'debug' || logIn.level === 'info' || logIn.level === 'warn' || logIn.level === 'error'
      ? logIn.level
      : base.logging.level;

  return {
    heos: {
      host: typeof heosIn.host === 'string' ? heosIn.host.trim() : base.heos.host,
      port: typeof heosIn.port === 'number' && heosIn.port > 0 ? heosIn.port : base.heos.port,
      playerPid:
        typeof heosIn.playerPid === 'number'
          ? heosIn.playerPid
          : heosIn.playerPid === null
            ? null
            : base.heos.playerPid,
      playerName: typeof heosIn.playerName === 'string' ? heosIn.playerName : base.heos.playerName,
      volumeSync: typeof heosIn.volumeSync === 'boolean' ? heosIn.volumeSync : base.heos.volumeSync,
      idleTimeoutMinutes:
        typeof heosIn.idleTimeoutMinutes === 'number' && heosIn.idleTimeoutMinutes >= 0
          ? heosIn.idleTimeoutMinutes
          : base.heos.idleTimeoutMinutes,
    },
    audio: {
      mode,
      codec,
      prefetchNext:
        typeof audioIn.prefetchNext === 'boolean' ? audioIn.prefetchNext : base.audio.prefetchNext,
    },
    cast: {
      deviceName:
        typeof castIn.deviceName === 'string' && castIn.deviceName.trim().length > 0
          ? castIn.deviceName.trim()
          : base.cast.deviceName,
      dialPort:
        typeof castIn.dialPort === 'number' && castIn.dialPort > 0 && castIn.dialPort < 65536
          ? castIn.dialPort
          : base.cast.dialPort,
      enableAutoplayOnConnect:
        typeof castIn.enableAutoplayOnConnect === 'boolean'
          ? castIn.enableAutoplayOnConnect
          : base.cast.enableAutoplayOnConnect,
    },
    network: {
      httpPort:
        typeof netIn.httpPort === 'number' && netIn.httpPort > 0 && netIn.httpPort < 65536
          ? netIn.httpPort
          : base.network.httpPort,
      publicHostIp:
        typeof netIn.publicHostIp === 'string' ? netIn.publicHostIp.trim() : base.network.publicHostIp,
    },
    logging: {
      level: logLevel,
    },
  };
}

export class ConfigStore extends EventEmitter {
  private readonly dataDir: string;
  private readonly configPath: string;
  private readonly cookiesPath: string;
  private config: BridgeConfig;

  constructor(dataDir = getDataDir()) {
    super();
    this.dataDir = dataDir;
    this.configPath = path.join(this.dataDir, 'config.json');
    this.cookiesPath = path.join(this.dataDir, 'cookies.txt');
    this.ensureDataDir();
    this.config = this.load();
  }

  private ensureDataDir(): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(path.join(this.dataDir, 'bin'), { recursive: true });
  }

  private load(): BridgeConfig {
    const defaults = getDefaultConfig();
    if (!fs.existsSync(this.configPath)) {
      this.saveRaw(defaults);
      return defaults;
    }

    try {
      const raw = fs.readFileSync(this.configPath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<Record<string, unknown>>;
      return deepMergeConfig(defaults, parsed);
    } catch {
      return defaults;
    }
  }

  private saveRaw(cfg: BridgeConfig): void {
    const tmpPath = `${this.configPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(cfg, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.configPath);
  }

  get(): BridgeConfig {
    return structuredClone(this.config);
  }

  update(patch: Partial<Record<string, unknown>>): BridgeConfig {
    const previous = structuredClone(this.config);
    this.config = deepMergeConfig(this.config, patch);
    this.saveRaw(this.config);
    this.emit('change', { previous, current: this.get() });
    return this.get();
  }

  getDataDir(): string {
    return this.dataDir;
  }

  getCookiesPath(): string {
    return this.cookiesPath;
  }

  hasCookies(): boolean {
    try {
      const stat = fs.statSync(this.cookiesPath);
      return stat.isFile() && stat.size > 0;
    } catch {
      return false;
    }
  }

  getCookiesMeta(): { present: boolean; size: number; updatedAt: string | null } {
    try {
      const stat = fs.statSync(this.cookiesPath);
      return {
        present: stat.isFile() && stat.size > 0,
        size: stat.size,
        updatedAt: stat.mtime.toISOString(),
      };
    } catch {
      return { present: false, size: 0, updatedAt: null };
    }
  }

  saveCookies(content: string): void {
    const normalized = content.replace(/\r\n/g, '\n').trim() + '\n';
    fs.writeFileSync(this.cookiesPath, normalized, { encoding: 'utf-8', mode: 0o600 });
  }

  deleteCookies(): void {
    if (fs.existsSync(this.cookiesPath)) {
      fs.unlinkSync(this.cookiesPath);
    }
  }

  resolvePublicHostIp(): string {
    if (this.config.network.publicHostIp) {
      return this.config.network.publicHostIp;
    }
    const ips = detectLocalIps();
    return ips[0] ?? '127.0.0.1';
  }

  getStreamBaseUrl(): string {
    const ip = this.resolvePublicHostIp();
    return `http://${ip}:${this.config.network.httpPort}`;
  }
}
