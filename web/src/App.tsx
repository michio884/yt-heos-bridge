import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AudioWaveform,
  Download,
  Globe,
  Languages,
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
import { useLanguage } from './i18n/LanguageContext';
import { LANGUAGE_LABELS, type Language } from './i18n/translations';
import type { BridgeConfig, BridgeStatusSnapshot, LogEntry } from './types';

type TabId = 'dashboard' | 'heos' | 'audio' | 'network' | 'ytdlp' | 'logs';

const LANGUAGES: Language[] = ['en', 'de', 'ja'];

export default function App() {
  const { language, setLanguage, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [status, setStatus] = useState<BridgeStatusSnapshot | null>(null);
  const [config, setConfig] = useState<BridgeConfig | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const tabs: Array<{ id: TabId; label: string; icon: typeof Activity }> = [
    { id: 'dashboard', label: t.app.tabs.dashboard, icon: Activity },
    { id: 'heos', label: t.app.tabs.heos, icon: Radio },
    { id: 'audio', label: t.app.tabs.audio, icon: AudioWaveform },
    { id: 'network', label: t.app.tabs.network, icon: Globe },
    { id: 'ytdlp', label: t.app.tabs.ytdlp, icon: Download },
    { id: 'logs', label: t.app.tabs.logs, icon: Terminal },
  ];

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
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-rose-700 shadow-md shadow-rose-900/40">
              <Music2 className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">ytm-heos-bridge</h1>
              <p className="text-[11px] text-zinc-400">{t.app.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Language Switcher */}
            <div className="inline-flex items-center rounded-xl border border-zinc-800 bg-zinc-900/90 p-0.5">
              <Languages className="ml-2 mr-1 hidden h-3.5 w-3.5 text-zinc-500 sm:block" />
              {LANGUAGES.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                    language === lang
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {LANGUAGE_LABELS[lang]}
                </button>
              ))}
            </div>

            {/* Live SSE Badge */}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                sseConnected
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              {sseConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{sseConnected ? t.app.live : t.app.connecting}</span>
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <nav className="-mb-px flex gap-1 overflow-x-auto pb-0.5">
            {tabs.map((tab) => {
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
            {t.app.loadingStatus}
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
            {activeTab === 'logs' && <LiveLogs logs={logs} onClearLocal={() => setLogs([])} />}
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
