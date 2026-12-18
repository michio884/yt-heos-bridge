export interface HeosDiscoveredDevice {
  ip: string;
  friendlyName: string;
  modelName: string;
  location?: string;
  usn?: string;
}

export interface HeosPlayer {
  name: string;
  pid: number;
  gid?: number;
  model: string;
  version: string;
  ip: string;
  network?: string;
  lineout?: number;
  serial?: string;
}

export type HeosPlayState = 'play' | 'pause' | 'stop';

export type HeosConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface HeosMessageEnvelope {
  heos: {
    command: string;
    result?: 'success' | 'fail';
    message?: string;
  };
  payload?: unknown;
}

export interface HeosVolumeState {
  pid: number;
  level: number;
  muted: boolean;
}

export interface HeosStateEvent {
  pid: number;
  state: HeosPlayState;
}
