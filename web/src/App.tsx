import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AudioWaveform,
  Download,
  Globe,
  Music2,
  Radio,
  Terminal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { api } from './api';
import { AudioConfig } from './components/AudioConfig';
import { Dashboard } from './components/Dashboard';
import { HeosConfig } from './components/HeosConfig';
import { LiveLogs } from './components/LiveLogs';
import { NetworkConfig } from './components/NetworkConfig';
import { YtdlpConfig } from './components/YtdlpConfig';
import type { BridgeConfig, BridgeStatusSnapshot, LogEntry } from './types';

type TabId = 'dashboard' | 'heos' | 'audio' | 'network' | 'ytdlp' | 'logs';

const TABS: Array<{ id: TabId; label: string; icon: typeof Activity }> = [
  { id: 'dashboard', label: 'Dashboard', icon: Activity },
  { id: 'heos', label: 'HEOS', icon: Radio },
  { id: 'audio', label: 'Audio & Stream', icon: AudioWaveform },
  { id: 'network', label: 'Netzwerk & Cast', icon: Globe },
  { id: 'ytdlp', label: 'YouTube / yt-dlp', icon: Download },
  { id: 'logs', label: 'Live-Logs', icon: Terminal },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [status, setStatus] = useState<BridgeStatusSnapshot | null>(null);
  const [config, setConfig] = useState<BridgeConfig | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    void api.getConfig().then(setConfig).catch(() => undefined);
    void api.getStatus().then(setStatus).catch(() => undefined);

    const es = new EventSource('/api/events');

    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);

    es.addEventListener('status', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as BridgeStatusSnapshot;
        setStatus(data);
      } catch {
        // ignore
      }
    });

    es.addEventListener('logs_init', (ev) => {
      try {
        const entries = JSON.parse((ev as MessageEvent).data) as LogEntry[];
        setLogs(entries);
      } catch {
        // ignore
      }
    });

    es.addEventListener('log', (ev) => {
      try {
        const entry = JSON.parse((ev as MessageEvent).data) as LogEntry;
        setLogs((prev) => {
          const next = [...prev, entry];
          return next.length > 600 ? next.slice(-600) : next;
        });
      } catch {
        // ignore
      }
    });

    return () => {
      es.close();
    };
  }, []);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-rose-700 shadow-md shadow-rose-900/40">
              <Music2 className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">ytm-heos-bridge</h1>
              <p className="text-[11px] text-zinc-400">YouTube Music Cast → Denon HEOS</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                sseConnected
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              {sseConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {sseConnected ? 'Live' : 'Verbinde...'}
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <nav className="-mb-px flex gap-1 overflow-x-auto pb-0.5">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition ${
                    active
                      ? 'border-rose-500 text-white'
                      : 'border-transparent text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {!status || !config ? (
          <div className="flex h-64 items-center justify-center text-sm text-zinc-400">
            Lade Bridge-Status...
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && <Dashboard status={status} onNotify={notify} />}
            {activeTab === 'heos' && (
              <HeosConfig
                config={config}
                status={status}
                onConfigSaved={setConfig}
                onNotify={notify}
              />
            )}
            {activeTab === 'audio' && (
              <AudioConfig config={config} onConfigSaved={setConfig} onNotify={notify} />
            )}
            {activeTab === 'network' && (
              <NetworkConfig
                config={config}
                status={status}
                onConfigSaved={setConfig}
                onNotify={notify}
              />
            )}
            {activeTab === 'ytdlp' && <YtdlpConfig status={status} onNotify={notify} />}
            {activeTab === 'logs' && (
              <LiveLogs logs={logs} onClearLocal={() => setLogs([])} />
            )}
          </>
        )}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            className={`rounded-xl border px-4 py-3 text-sm font-medium shadow-xl backdrop-blur-md ${
              toast.type === 'error'
                ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
                : 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100'
            }`}
          >
            {toast.msg}
          </div>
        </div>
      )}
    </div>
  );
}
