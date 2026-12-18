import { useEffect, useState } from 'react';
import { Globe, RefreshCw, Save } from 'lucide-react';
import { api } from '../api';
import { useLanguage } from '../i18n/LanguageContext';
import type { BridgeConfig, BridgeStatusSnapshot, LogLevel } from '../types';

interface Props {
  config: BridgeConfig;
  status: BridgeStatusSnapshot;
  onConfigSaved: (cfg: BridgeConfig) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function NetworkConfig({ config, status, onConfigSaved, onNotify }: Props) {
  const { t } = useLanguage();
  const n = t.network;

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
          httpPort: Number(httpPort) || 9090,
        },
        logging: {
          level: logLevel,
        },
      });
      onConfigSaved(res.config);
      onNotify(
        res.config.network.httpPort !== config.network.httpPort ? n.savedRestartToast : n.savedToast,
        'success',
      );
    } catch (err) {
      onNotify(`${n.saveFailed}: ${(err as Error).message}`, 'error');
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
            {n.title}
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">{n.subtitle}</p>
        </div>

        <button
          onClick={() =>
            void api
              .restartCast()
              .then(() => onNotify(n.castRestarted, 'success'))
              .catch((err) => onNotify((err as Error).message, 'error'))
          }
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {n.restartCast}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">{n.deviceName}</label>
          <input
            type="text"
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            placeholder={n.deviceNamePlaceholder}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">{n.dialPort}</label>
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
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">{n.hostIpOverride}</label>
          <input
            type="text"
            value={publicHostIp}
            onChange={(e) => setPublicHostIp(e.target.value)}
            placeholder={n.autoPlaceholder(status.network.resolvedHostIp)}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
            <span>{n.detectedIps}</span>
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
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">{n.httpPort}</label>
          <input
            type="number"
            value={httpPort}
            onChange={(e) => setHttpPort(Number(e.target.value))}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-zinc-500">{n.httpPortHint}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2 border-t border-zinc-800">
        <label className="flex items-start justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-950 p-4 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-zinc-100">{n.autoplayTitle}</div>
            <div className="text-xs text-zinc-400 mt-0.5">{n.autoplayDesc}</div>
          </div>
          <input
            type="checkbox"
            checked={enableAutoplay}
            onChange={(e) => setEnableAutoplay(e.target.checked)}
            className="mt-1 h-4 w-4 rounded accent-rose-500"
          />
        </label>

        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
          <label className="block text-sm font-medium text-zinc-100 mb-1.5">{n.logLevelTitle}</label>
          <select
            value={logLevel}
            onChange={(e) => setLogLevel(e.target.value as LogLevel)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          >
            <option value="debug">{n.logLevels.debug}</option>
            <option value="info">{n.logLevels.info}</option>
            <option value="warn">{n.logLevels.warn}</option>
            <option value="error">{n.logLevels.error}</option>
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
          {saving ? n.saving : n.saveButton}
        </button>
      </div>
    </div>
  );
}
