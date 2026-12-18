import type { BridgeConfig, BridgeStatusSnapshot, HeosDiscoveredDevice, HeosPlayer } from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

export const api = {
  getStatus: () => requestJson<BridgeStatusSnapshot>('/api/status'),
  getConfig: () => requestJson<BridgeConfig>('/api/config'),
  updateConfig: (patch: Record<string, unknown>) =>
    requestJson<{ ok: boolean; config: BridgeConfig }>('/api/config', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  discoverHeos: () =>
    requestJson<{ ok: boolean; devices: HeosDiscoveredDevice[] }>('/api/heos/discover', {
      method: 'POST',
    }),
  getHeosPlayers: () => requestJson<{ ok: boolean; players: HeosPlayer[] }>('/api/heos/players'),

  regeneratePairingCode: () =>
    requestJson<{ ok: boolean }>('/api/cast/pairing-code/regenerate', { method: 'POST' }),
  restartCast: () => requestJson<{ ok: boolean }>('/api/cast/restart', { method: 'POST' }),

  playPause: () => requestJson<{ ok: boolean }>('/api/player/play-pause', { method: 'POST' }),
  stop: () => requestJson<{ ok: boolean }>('/api/player/stop', { method: 'POST' }),
  next: () => requestJson<{ ok: boolean }>('/api/player/next', { method: 'POST' }),
  previous: () => requestJson<{ ok: boolean }>('/api/player/previous', { method: 'POST' }),
  seek: (position: number) =>
    requestJson<{ ok: boolean }>('/api/player/seek', {
      method: 'POST',
      body: JSON.stringify({ position }),
    }),
  setVolume: (level?: number, muted?: boolean) =>
    requestJson<{ ok: boolean }>('/api/player/volume', {
      method: 'POST',
      body: JSON.stringify({ level, muted }),
    }),

  getYtdlpVersion: () => requestJson<{ version: string; binaryPath: string }>('/api/ytdlp/version'),
  updateYtdlp: () =>
    requestJson<{ ok: boolean; version: string; binaryPath: string }>('/api/ytdlp/update', {
      method: 'POST',
    }),

  saveCookies: (content: string) =>
    requestJson<{ ok: boolean }>('/api/cookies', {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),
  deleteCookies: () => requestJson<{ ok: boolean }>('/api/cookies', { method: 'DELETE' }),

  clearLogs: () => requestJson<{ ok: boolean }>('/api/logs', { method: 'DELETE' }),
};
