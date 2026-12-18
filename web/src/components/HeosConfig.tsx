import { useEffect, useState } from 'react';
import { Radio, RefreshCw, Save, Search } from 'lucide-react';
import { api } from '../api';
import { useLanguage } from '../i18n/LanguageContext';
import type { BridgeConfig, BridgeStatusSnapshot, HeosDiscoveredDevice } from '../types';

interface Props {
  config: BridgeConfig;
  status: BridgeStatusSnapshot;
  onConfigSaved: (cfg: BridgeConfig) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function HeosConfig({ config, status, onConfigSaved, onNotify }: Props) {
  const { t } = useLanguage();
  const h = t.heos;

  const [host, setHost] = useState(config.heos.host);
  const [port, setPort] = useState(config.heos.port);
  const [playerPid, setPlayerPid] = useState<string>(
    config.heos.playerPid !== null ? String(config.heos.playerPid) : '',
  );
  const [volumeSync, setVolumeSync] = useState(config.heos.volumeSync);
  const [idleTimeoutMinutes, setIdleTimeoutMinutes] = useState(config.heos.idleTimeoutMinutes);

  const [scanning, setScanning] = useState(false);
  const [discovered, setDiscovered] = useState<HeosDiscoveredDevice[]>([]);
  const [refreshingPlayers, setRefreshingPlayers] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setHost(config.heos.host);
    setPort(config.heos.port);
    setPlayerPid(config.heos.playerPid !== null ? String(config.heos.playerPid) : '');
    setVolumeSync(config.heos.volumeSync);
    setIdleTimeoutMinutes(config.heos.idleTimeoutMinutes);
  }, [config]);

  const handleDiscover = async () => {
    setScanning(true);
    try {
      const res = await api.discoverHeos();
      setDiscovered(res.devices);
      if (res.devices.length === 0) {
        onNotify(h.noDevicesFound, 'error');
      } else {
        onNotify(h.devicesFound(res.devices.length), 'success');
      }
    } catch (err) {
      onNotify(`${h.scanFailed}: ${(err as Error).message}`, 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleRefreshPlayers = async () => {
    setRefreshingPlayers(true);
    try {
      const res = await api.getHeosPlayers();
      onNotify(h.playersLoaded(res.players.length), 'success');
    } catch (err) {
      onNotify(`${h.playersFailed}: ${(err as Error).message}`, 'error');
    } finally {
      setRefreshingPlayers(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const pidNum = playerPid ? Number.parseInt(playerPid, 10) : null;
      const selectedPlayer = status.heos.players.find((p) => p.pid === pidNum);
      const res = await api.updateConfig({
        heos: {
          host: host.trim(),
          port: Number(port) || 1255,
          playerPid: Number.isFinite(pidNum) ? pidNum : null,
          playerName: selectedPlayer?.name ?? (pidNum === null ? '' : config.heos.playerName),
          volumeSync,
          idleTimeoutMinutes: Math.max(0, Number(idleTimeoutMinutes) || 0),
        },
      });
      onConfigSaved(res.config);
      onNotify(h.savedToast, 'success');
    } catch (err) {
      onNotify(`${h.saveFailed}: ${(err as Error).message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100 flex items-center gap-2">
              <Radio className="h-5 w-5 text-violet-400" />
              {h.title}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">{h.subtitle}</p>
          </div>

          <button
            onClick={() => void handleDiscover()}
            disabled={scanning}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-700 disabled:opacity-50 transition"
          >
            <Search className={`h-4 w-4 ${scanning ? 'animate-pulse text-rose-400' : ''}`} />
            {scanning ? h.scanning : h.scanNetwork}
          </button>
        </div>

        {/* Discovered Devices */}
        {discovered.length > 0 && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-2">
            <div className="text-xs font-medium text-zinc-400 uppercase tracking-wide">
              {h.discoveredDevices}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {discovered.map((dev) => (
                <button
                  key={dev.ip}
                  onClick={() => setHost(dev.ip)}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                    host === dev.ip
                      ? 'border-rose-500/60 bg-rose-500/10'
                      : 'border-zinc-800 bg-zinc-900 hover:border-zinc-700'
                  }`}
                >
                  <div>
                    <div className="text-sm font-medium text-zinc-100">{dev.friendlyName}</div>
                    <div className="text-xs text-zinc-400">
                      {dev.modelName} · <span className="font-mono">{dev.ip}</span>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-rose-400">{h.apply}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* IP & Port */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">{h.receiverIp}</label>
            <input
              type="text"
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder={h.receiverIpPlaceholder}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:border-rose-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">{h.tcpPort}</label>
            <input
              type="number"
              value={port}
              onChange={(e) => setPort(Number(e.target.value))}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Player Dropdown */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-medium text-zinc-300">{h.playerPid}</label>
            <button
              onClick={() => void handleRefreshPlayers()}
              disabled={refreshingPlayers || status.heos.status !== 'connected'}
              className="inline-flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300 disabled:opacity-40"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshingPlayers ? 'animate-spin' : ''}`} />
              {h.fetchPlayers}
            </button>
          </div>
          <select
            value={playerPid}
            onChange={(e) => setPlayerPid(e.target.value)}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          >
            <option value="">{h.selectPlayerPlaceholder}</option>
            {status.heos.players.map((p) => (
              <option key={p.pid} value={String(p.pid)}>
                {p.name} ({p.model} · PID {p.pid})
              </option>
            ))}
            {playerPid && !status.heos.players.some((p) => String(p.pid) === playerPid) && (
              <option value={playerPid}>
                {config.heos.playerName || h.savedPlayer} (PID {playerPid})
              </option>
            )}
          </select>
        </div>

        {/* Volume Sync & Idle Timeout */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2 border-t border-zinc-800">
          <label className="flex items-start justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-950 p-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-zinc-100">{h.volumeSyncTitle}</div>
              <div className="text-xs text-zinc-400 mt-0.5">{h.volumeSyncDesc}</div>
            </div>
            <input
              type="checkbox"
              checked={volumeSync}
              onChange={(e) => setVolumeSync(e.target.checked)}
              className="mt-1 h-4 w-4 rounded accent-rose-500"
            />
          </label>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
            <label className="block text-sm font-medium text-zinc-100">{h.idleTimeoutTitle}</label>
            <p className="text-xs text-zinc-400 mt-0.5 mb-2">{h.idleTimeoutDesc}</p>
            <input
              type="number"
              min={0}
              max={240}
              value={idleTimeoutMinutes}
              onChange={(e) => setIdleTimeoutMinutes(Number(e.target.value))}
              className="w-28 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50 transition"
          >
            <Save className="h-4 w-4" />
            {saving ? h.saving : h.saveButton}
          </button>
        </div>
      </div>
    </div>
  );
}
