import { useEffect, useState } from 'react';
import { Globe, RefreshCw, Save } from 'lucide-react';
import { api } from '../api';
import type { BridgeConfig, BridgeStatusSnapshot, LogLevel } from '../types';

interface Props {
  config: BridgeConfig;
  status: BridgeStatusSnapshot;
  onConfigSaved: (cfg: BridgeConfig) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function NetworkConfig({ config, status, onConfigSaved, onNotify }: Props) {
  const [deviceName, setDeviceName] = useState(config.cast.deviceName);
  const [dialPort, setDialPort] = useState(config.cast.dialPort);
  const [enableAutoplay, setEnableAutoplay] = useState(config.cast.enableAutoplayOnConnect);
  const [publicHostIp, setPublicHostIp] = useState(config.network.publicHostIp);
  const [httpPort, setHttpPort] = useState(config.network.httpPort);
  const [logLevel, setLogLevel] = useState<LogLevel>(config.logging.level);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDeviceName(config.cast.deviceName);
    setDialPort(config.cast.dialPort);
    setEnableAutoplay(config.cast.enableAutoplayOnConnect);
    setPublicHostIp(config.network.publicHostIp);
    setHttpPort(config.network.httpPort);
    setLogLevel(config.logging.level);
  }, [config]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.updateConfig({
        cast: {
          deviceName: deviceName.trim(),
          dialPort: Number(dialPort) || 8008,
          enableAutoplayOnConnect: enableAutoplay,
        },
        network: {
          publicHostIp: publicHostIp.trim(),
          httpPort: Number(httpPort) || 8080,
        },
        logging: {
          level: logLevel,
        },
      });
      onConfigSaved(res.config);
      onNotify(
        res.config.network.httpPort !== config.network.httpPort
          ? 'Gespeichert. Hinweis: Ein neuer HTTP-Port erfordert einen Container-Neustart.'
          : 'Netzwerk- & Cast-Einstellungen gespeichert',
        'success',
      );
    } catch (err) {
      onNotify(`Speichern fehlgeschlagen: ${(err as Error).message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-100 flex items-center gap-2">
            <Globe className="h-5 w-5 text-sky-400" />
            Netzwerk & Cast-Einstellungen
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Anzeigename im Cast-Menü sowie erreichbare Host-IP für den Denon Receiver.
          </p>
        </div>

        <button
          onClick={() =>
            void api
              .restartCast()
              .then(() => onNotify('Cast-Empfänger neu gestartet', 'success'))
              .catch((err) => onNotify((err as Error).message, 'error'))
          }
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Cast-Empfänger neu starten
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Anzeigename des Cast-Geräts
          </label>
          <input
            type="text"
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            placeholder="z. B. Denon X2600H"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            DIAL-Port (YouTube Cast Discovery)
          </label>
          <input
            type="number"
            value={dialPort}
            onChange={(e) => setDialPort(Number(e.target.value))}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-2 border-t border-zinc-800">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Host-IP-Override (für Denon erreichbare IP)
          </label>
          <input
            type="text"
            value={publicHostIp}
            onChange={(e) => setPublicHostIp(e.target.value)}
            placeholder={`Automatisch (${status.network.resolvedHostIp})`}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
            <span>Erkannte Host-IPs:</span>
            {status.network.detectedIps.map((ip) => (
              <button
                key={ip}
                type="button"
                onClick={() => setPublicHostIp(ip)}
                className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 font-mono text-zinc-300 hover:border-rose-500/60 hover:text-white transition"
              >
                {ip}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">HTTP-Port</label>
          <input
            type="number"
            value={httpPort}
            onChange={(e) => setHttpPort(Number(e.target.value))}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-zinc-500">Änderung nach Neustart aktiv.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2 border-t border-zinc-800">
        <label className="flex items-start justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-950 p-4 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-zinc-100">Autoplay bei Verbindung aktivieren</div>
            <div className="text-xs text-zinc-400 mt-0.5">
              Spielt automatisch ähnliche Titel weiter, wenn die Warteschlange endet.
            </div>
          </div>
          <input
            type="checkbox"
            checked={enableAutoplay}
            onChange={(e) => setEnableAutoplay(e.target.checked)}
            className="mt-1 h-4 w-4 rounded accent-rose-500"
          />
        </label>

        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
          <label className="block text-sm font-medium text-zinc-100 mb-1.5">Backend Log-Level</label>
          <select
            value={logLevel}
            onChange={(e) => setLogLevel(e.target.value as LogLevel)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          >
            <option value="debug">Debug (ausführlich)</option>
            <option value="info">Info (Standard)</option>
            <option value="warn">Warn</option>
            <option value="error">Error</option>
          </select>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50 transition"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Speichere...' : 'Netzwerk-Einstellungen speichern'}
        </button>
      </div>
    </div>
  );
}
