import { useEffect, useState, type ChangeEvent } from 'react';
import { Cookie, Download, KeyRound, Trash2, Upload } from 'lucide-react';
import { api } from '../api';
import { useLanguage } from '../i18n/LanguageContext';
import type { BridgeStatusSnapshot } from '../types';

interface Props {
  status: BridgeStatusSnapshot;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function YtdlpConfig({ status, onNotify }: Props) {
  const { t } = useLanguage();
  const y = t.ytdlp;

  const [ytdlpVersion, setYtdlpVersion] = useState<string | null>(null);
  const [ytdlpError, setYtdlpError] = useState(false);
  const [binaryPath, setBinaryPath] = useState<string>('');
  const [updating, setUpdating] = useState(false);

  const [cookiesText, setCookiesText] = useState('');
  const [savingCookies, setSavingCookies] = useState(false);

  useEffect(() => {
    void api
      .getYtdlpVersion()
      .then((info) => {
        setYtdlpVersion(info.version);
        setBinaryPath(info.binaryPath);
        setYtdlpError(false);
      })
      .catch(() => setYtdlpError(true));
  }, []);

  const handleUpdateYtdlp = async () => {
    setUpdating(true);
    try {
      const res = await api.updateYtdlp();
      setYtdlpVersion(res.version);
      setBinaryPath(res.binaryPath);
      setYtdlpError(false);
      onNotify(y.updatedToast(res.version), 'success');
    } catch (err) {
      onNotify(`${y.updateFailed}: ${(err as Error).message}`, 'error');
    } finally {
      setUpdating(false);
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCookiesText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleSaveCookies = async () => {
    if (!cookiesText.trim()) {
      onNotify(y.emptyCookiesError, 'error');
      return;
    }
    setSavingCookies(true);
    try {
      await api.saveCookies(cookiesText);
      setCookiesText('');
      onNotify(y.cookiesSavedToast, 'success');
    } catch (err) {
      onNotify(`${y.saveFailed}: ${(err as Error).message}`, 'error');
    } finally {
      setSavingCookies(false);
    }
  };

  const handleDeleteCookies = async () => {
    try {
      await api.deleteCookies();
      onNotify(y.cookiesDeletedToast, 'success');
    } catch (err) {
      onNotify(`${y.deleteFailed}: ${(err as Error).message}`, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* yt-dlp Version & Update */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100 flex items-center gap-2">
              <Download className="h-5 w-5 text-emerald-400" />
              {y.engineTitle}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {y.engineSubtitlePrefix}
              <code className="text-zinc-300">/data/bin/yt-dlp</code>
              {y.engineSubtitleSuffix}
            </p>
          </div>

          <button
            onClick={() => void handleUpdateYtdlp()}
            disabled={updating}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition"
          >
            <Download className={`h-4 w-4 ${updating ? 'animate-bounce' : ''}`} />
            {updating ? y.updatingButton : y.updateButton}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3.5">
            <div className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              {y.installedVersion}
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-zinc-100">
              {ytdlpError ? y.fetchError : (ytdlpVersion ?? y.loading)}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3.5">
            <div className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              {y.activeBinaryPath}
            </div>
            <div className="mt-1 truncate font-mono text-sm text-zinc-300">{binaryPath || '—'}</div>
          </div>
        </div>
      </div>

      {/* Cookies Upload / Management */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100 flex items-center gap-2">
              <Cookie className="h-5 w-5 text-amber-400" />
              {y.cookiesTitle}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">{y.cookiesSubtitle}</p>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                status.cookies.present
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {status.cookies.present
                ? y.cookiesActive(Math.max(1, Math.round(status.cookies.size / 1024)))
                : y.cookiesNotSet}
            </span>
            {status.cookies.present && (
              <button
                onClick={() => void handleDeleteCookies()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {y.deleteButton}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition">
            <Upload className="h-4 w-4" />
            {y.chooseFile}
            <input type="file" accept=".txt,text/plain" onChange={handleFileUpload} className="hidden" />
          </label>
          <span className="text-xs text-zinc-500">{y.orPasteHint}</span>
        </div>

        <textarea
          rows={7}
          value={cookiesText}
          onChange={(e) => setCookiesText(e.target.value)}
          placeholder="# Netscape HTTP Cookie File&#10;.youtube.com	TRUE	/	TRUE	..."
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 font-mono text-xs text-zinc-200 placeholder-zinc-600 focus:border-rose-500 focus:outline-none"
        />

        <div className="flex justify-end">
          <button
            onClick={() => void handleSaveCookies()}
            disabled={savingCookies || !cookiesText.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-40 transition"
          >
            <KeyRound className="h-4 w-4" />
            {savingCookies ? y.saving : y.saveCookiesButton}
          </button>
        </div>
      </div>
    </div>
  );
}
