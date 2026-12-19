import { useEffect, useRef, useState } from 'react';
import { Terminal, Trash2 } from 'lucide-react';
import { api } from '../api';
import { useLanguage } from '../i18n/LanguageContext';
import type { LogEntry, LogLevel } from '../types';

interface Props {
  logs: LogEntry[];
  onClearLocal: () => void;
}

const LEVELS: LogLevel[] = ['debug', 'info', 'warn', 'error'];

const LEVEL_STYLES: Record<LogLevel, string> = {
  debug: 'text-zinc-400 bg-zinc-800/80',
  info: 'text-sky-300 bg-sky-500/15',
  warn: 'text-amber-300 bg-amber-500/15',
  error: 'text-rose-300 bg-rose-500/20',
};

const LOCALE_MAP = {
  en: 'en-US',
  de: 'de-DE',
  ja: 'ja-JP',
} as const;

export function LiveLogs({ logs, onClearLocal }: Props) {
  const { language, t } = useLanguage();
  const l = t.logs;

  const [enabledLevels, setEnabledLevels] = useState<Record<LogLevel, boolean>>({
    debug: false,
    info: true,
    warn: true,
    error: true,
  });
  const [search, setSearch] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const filtered = logs.filter((entry) => {
    if (!enabledLevels[entry.level]) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      entry.message.toLowerCase().includes(q) ||
      entry.scope.toLowerCase().includes(q) ||
      entry.level.includes(q)
    );
  });

  useEffect(() => {
    if (autoScroll && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [filtered.length, autoScroll]);

  const toggleLevel = (lvl: LogLevel) => {
    setEnabledLevels((prev) => ({ ...prev, [lvl]: !prev[lvl] }));
  };

  const handleClear = async () => {
    onClearLocal();
    try {
      await api.clearLogs();
    } catch {
      // ignore
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-zinc-100 flex items-center gap-2">
          <Terminal className="h-5 w-5 text-emerald-400" />
          {l.title}
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {LEVELS.map((lvl) => (
            <button
              key={lvl}
              onClick={() => toggleLevel(lvl)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold uppercase transition ${
                enabledLevels[lvl]
                  ? LEVEL_STYLES[lvl]
                  : 'bg-zinc-950 text-zinc-600 border border-zinc-800'
              }`}
            >
              {lvl}
            </button>
          ))}

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={l.filterPlaceholder}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1 text-xs text-zinc-200 placeholder-zinc-600 focus:border-rose-500 focus:outline-none w-36"
          />

          <label className="inline-flex items-center gap-1.5 text-xs text-zinc-400 cursor-pointer ml-1">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="accent-rose-500"
            />
            {l.autoScroll}
          </label>

          <button
            onClick={() => void handleClear()}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-400 hover:text-rose-300 hover:border-rose-500/40 transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {l.clear}
          </button>
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        className="h-[480px] overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed"
      >
        {filtered.length === 0 ? (
          <div className="flex h-full items-center justify-center text-zinc-600">{l.empty}</div>
        ) : (
          <div className="space-y-1">
            {filtered.map((entry) => (
              <div key={entry.id} className="flex items-start gap-2 hover:bg-zinc-900/60 px-1.5 py-0.5 rounded">
                <span className="shrink-0 text-zinc-500">
                  {new Date(entry.timestamp).toLocaleTimeString(LOCALE_MAP[language], { hour12: false })}
                </span>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.2 text-[10px] font-bold uppercase ${LEVEL_STYLES[entry.level]}`}
                >
                  {entry.level}
                </span>
                <span className="shrink-0 text-violet-400">[{entry.scope}]</span>
                <span className="break-all text-zinc-200">{entry.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
