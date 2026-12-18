import { useState } from 'react';
import {
  Cast,
  Copy,
  Check,
  Disc3,
  Pause,
  Play,
  Radio,
  RefreshCw,
  SkipBack,
  SkipForward,
  Smartphone,
  Square,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../api';
import type { BridgeStatusSnapshot } from '../types';

interface Props {
  status: BridgeStatusSnapshot;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function Dashboard({ status, onNotify }: Props) {
  const [copied, setCopied] = useState(false);
  const [seekingPos, setSeekingPos] = useState<number | null>(null);

  const np = status.nowPlaying;
  const duration = np?.duration ?? 0;
  const position = seekingPos ?? np?.position ?? 0;

  const copyCode = async () => {
    if (!status.cast.pairingCode) return;
    try {
      await navigator.clipboard.writeText(status.cast.pairingCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Kopieren fehlgeschlagen', 'error');
    }
  };

  const handleAction = async (fn: () => Promise<unknown>, errLabel: string) => {
    try {
      await fn();
    } catch (err) {
      onNotify(`${errLabel}: ${(err as Error).message}`, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Overview Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Cast Receiver Status */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-medium tracking-wide text-zinc-400 uppercase">
              <Cast className="h-4 w-4 text-rose-400" />
              Cast-Empfänger
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                status.cast.status === 'running'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  status.cast.status === 'running' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              {status.cast.status === 'running' ? 'Aktiv' : status.cast.status}
            </span>
          </div>
          <p className="mt-2 truncate text-base font-semibold text-zinc-100">{status.cast.deviceName}</p>
          <p className="text-xs text-zinc-400">DIAL Port {status.cast.dialPort}</p>
        </div>

        {/* Connected Senders */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-medium tracking-wide text-zinc-400 uppercase">
              <Smartphone className="h-4 w-4 text-sky-400" />
              Verbundene Geräte
            </span>
            <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-300">
              {status.cast.connectedSenders.length}
            </span>
          </div>
          {status.cast.connectedSenders.length > 0 ? (
            <div className="mt-2 space-y-1">
              {status.cast.connectedSenders.map((s) => (
                <div key={s.id} className="truncate text-sm font-medium text-zinc-100">
                  {s.name} {s.userName ? <span className="text-zinc-400">({s.userName})</span> : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-zinc-400">Kein Smartphone verbunden</p>
          )}
        </div>

        {/* HEOS Receiver Status */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-medium tracking-wide text-zinc-400 uppercase">
              <Radio className="h-4 w-4 text-violet-400" />
              Denon HEOS
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                status.heos.status === 'connected'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : status.heos.status === 'connecting'
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  status.heos.status === 'connected'
                    ? 'bg-emerald-400'
                    : status.heos.status === 'connecting'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-rose-400'
                }`}
              />
              {status.heos.status === 'connected'
                ? 'Verbunden'
                : status.heos.status === 'connecting'
                  ? 'Verbinde...'
                  : 'Getrennt'}
            </span>
          </div>
          <p className="mt-2 truncate text-base font-semibold text-zinc-100">
            {status.heos.playerName || status.heos.host || 'Nicht konfiguriert'}
          </p>
          <p className="truncate text-xs text-zinc-400">
            {status.heos.host
              ? `${status.heos.host}:${status.heos.port}${status.heos.playerPid ? ` · PID ${status.heos.playerPid}` : ''}`
              : 'IP in HEOS-Einstellungen hinterlegen'}
          </p>
        </div>
      </div>

      {/* Main Grid: Now Playing + TV Code */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Now Playing & Controls */}
        <div className="lg:col-span-2 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <h2 className="text-sm font-semibold tracking-wide text-zinc-300 uppercase">Now Playing</h2>
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-300">
                {status.audio.mode === 'continuous' ? 'Ohne Pausen (Continuous)' : 'Standard (Track-basiert)'}
              </span>
              <span className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-300 uppercase">
                {status.audio.codec}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            {np?.thumbnail ? (
              <img
                src={np.thumbnail}
                alt={np.title}
                className="h-32 w-32 shrink-0 rounded-xl border border-zinc-700/60 object-cover shadow-lg"
              />
            ) : (
              <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-600">
                <Disc3 className={`h-12 w-12 ${np?.state === 'playing' ? 'animate-spin text-rose-500/70' : ''}`} />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-3">
              <div>
                <h3 className="truncate text-xl font-bold text-zinc-50">
                  {np ? np.title : 'Keine aktive Wiedergabe'}
                </h3>
                <p className="truncate text-sm text-zinc-400">
                  {np ? `${np.artist}${np.album ? ` · ${np.album}` : ''}` : 'Starte einen Titel in YouTube Music und wähle diese Bridge als Cast-Ziel.'}
                </p>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1">
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  step={1}
                  disabled={!np || duration <= 0}
                  value={Math.min(position, duration || 100)}
                  onChange={(e) => setSeekingPos(Number(e.target.value))}
                  onMouseUp={() => {
                    if (seekingPos !== null) {
                      const target = seekingPos;
                      setSeekingPos(null);
                      void handleAction(() => api.seek(target), 'Seek fehlgeschlagen');
                    }
                  }}
                  onTouchEnd={() => {
                    if (seekingPos !== null) {
                      const target = seekingPos;
                      setSeekingPos(null);
                      void handleAction(() => api.seek(target), 'Seek fehlgeschlagen');
                    }
                  }}
                  className="w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                />
                <div className="flex justify-between text-xs font-mono text-zinc-400">
                  <span>{formatTime(position)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Transport + Volume Controls */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 pt-5">
            <div className="flex items-center gap-2">
              <button
                onClick={() => void handleAction(api.previous, 'Zurück')}
                className="rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 text-zinc-300 hover:border-zinc-700 hover:text-white transition"
                title="Vorheriger Titel"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                onClick={() => void handleAction(api.playPause, 'Play/Pause')}
                className="rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 transition flex items-center gap-2 shadow-sm shadow-rose-900/40"
              >
                {np?.state === 'playing' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {np?.state === 'playing' ? 'Pause' : 'Abspielen'}
              </button>
              <button
                onClick={() => void handleAction(api.next, 'Weiter')}
                className="rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 text-zinc-300 hover:border-zinc-700 hover:text-white transition"
                title="Nächster Titel"
              >
                <SkipForward className="h-4 w-4" />
              </button>
              <button
                onClick={() => void handleAction(api.stop, 'Stop')}
                className="rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 text-zinc-300 hover:border-rose-500/50 hover:text-rose-300 transition"
                title="Stoppen"
              >
                <Square className="h-4 w-4" />
              </button>
            </div>

            {/* Volume Control */}
            <div className="flex items-center gap-3 min-w-[200px] flex-1 sm:flex-initial">
              <button
                onClick={() =>
                  void handleAction(
                    () => api.setVolume(status.volume.level, !status.volume.muted),
                    'Mute',
                  )
                }
                className="rounded-lg p-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white transition"
                title={status.volume.muted ? 'Stummschaltung aufheben' : 'Stummschalten'}
              >
                {status.volume.muted ? (
                  <VolumeX className="h-5 w-5 text-rose-400" />
                ) : (
                  <Volume2 className="h-5 w-5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={status.volume.level}
                onChange={(e) =>
                  void handleAction(
                    () => api.setVolume(Number(e.target.value), status.volume.muted),
                    'Lautstärke',
                  )
                }
                className="w-32 sm:w-36 cursor-pointer"
              />
              <span className="w-9 text-right text-xs font-mono text-zinc-300">
                {status.volume.level}%
              </span>
            </div>
          </div>
        </div>

        {/* TV Pairing Code Card */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold tracking-wide text-zinc-300 uppercase">
              <Tv className="h-4 w-4 text-rose-400" />
              TV-Kopplungscode
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              In der YouTube Music App unter{' '}
              <span className="text-zinc-200">Cast-Symbol → Mit TV-Code verknüpfen</span> eingeben. Ideal bei
              VLANs oder getrennten Subnetzen.
            </p>

            <div className="mt-5 rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-center">
              {status.cast.pairingCodeLoading ? (
                <div className="text-sm text-zinc-400 animate-pulse">Generiere Code...</div>
              ) : status.cast.pairingCode ? (
                <div className="font-mono text-2xl font-bold tracking-wider text-zinc-50 select-all">
                  {status.cast.pairingCode}
                </div>
              ) : (
                <div className="text-sm text-zinc-500">Kein Code verfügbar</div>
              )}
            </div>
          </div>

          <div className="mt-5 flex items-center gap-2">
            <button
              onClick={() => void copyCode()}
              disabled={!status.cast.pairingCode}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-40 transition"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Kopiert' : 'Kopieren'}
            </button>
            <button
              onClick={() =>
                void handleAction(async () => {
                  await api.regeneratePairingCode();
                  onNotify('Neuer TV-Kopplungscode angefordert', 'success');
                }, 'TV-Code')
              }
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${status.cast.pairingCodeLoading ? 'animate-spin' : ''}`} />
              Neu generieren
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
