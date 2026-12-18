export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type StreamMode = 'continuous' | 'standard';
export type AudioCodec = 'flac' | 'mp3' | 'aac';

export interface LogEntry {
  id: number;
  timestamp: string;
  level: LogLevel;
  scope: string;
  message: string;
}

export interface HeosPlayer {
  name: string;
  pid: number;
  gid?: number;
  model: string;
  version: string;
  ip: string;
}

export interface HeosDiscoveredDevice {
  ip: string;
  friendlyName: string;
  modelName: string;
  location?: string;
}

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

export interface NowPlayingInfo {
  videoId: string;
  title: string;
  artist: string;
  album: string;
  thumbnail: string;
  duration: number;
  position: number;
  state: 'idle' | 'loading' | 'playing' | 'paused' | 'stopped';
  mode: StreamMode;
  codec: AudioCodec;
}

export interface BridgeStatusSnapshot {
  timestamp: string;
  heos: {
    status: 'disconnected' | 'connecting' | 'connected' | 'error';
    host: string;
    port: number;
    playerPid: number | null;
    playerName: string;
    lastError: string | null;
    players: HeosPlayer[];
  };
  cast: {
    status: 'stopped' | 'stopping' | 'starting' | 'running';
    deviceName: string;
    dialPort: number;
    pairingCode: string | null;
    pairingCodeUpdatedAt: string | null;
    pairingCodeLoading: boolean;
    connectedSenders: Array<{
      id: string;
      name: string;
      app: string | null;
      userName?: string;
      userThumbnail?: string;
    }>;
    lastError: string | null;
  };
  nowPlaying: NowPlayingInfo | null;
  volume: {
    level: number;
    muted: boolean;
  };
  audio: {
    mode: StreamMode;
    codec: AudioCodec;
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
