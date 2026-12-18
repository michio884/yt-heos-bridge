import { useEffect, useState } from 'react';
import { AudioWaveform, CheckCircle2, Save, Sparkles, Zap } from 'lucide-react';
import { api } from '../api';
import type { AudioCodec, BridgeConfig, StreamMode } from '../types';

interface Props {
  config: BridgeConfig;
  onConfigSaved: (cfg: BridgeConfig) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const CODECS: Array<{ id: AudioCodec; title: string; subtitle: string; badge: string }> = [
  { id: 'flac', title: 'FLAC', subtitle: 'Verlustfreie PCM-Kompression (44.1 kHz / 16-bit)', badge: 'Standard' },
  { id: 'mp3', title: 'MP3', subtitle: '320 kbps CBR — maximale Kompatibilität', badge: '320 kbps' },
  { id: 'aac', title: 'AAC', subtitle: '256 kbps ADTS — geringe Bandbreite', badge: '256 kbps' },
];

export function AudioConfig({ config, onConfigSaved, onNotify }: Props) {
  const [mode, setMode] = useState<StreamMode>(config.audio.mode);
  const [codec, setCodec] = useState<AudioCodec>(config.audio.codec);
  const [prefetchNext, setPrefetchNext] = useState(config.audio.prefetchNext);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMode(config.audio.mode);
    setCodec(config.audio.codec);
    setPrefetchNext(config.audio.prefetchNext);
  }, [config]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.updateConfig({
        audio: { mode, codec, prefetchNext },
      });
      onConfigSaved(res.config);
      onNotify('Audio- & Streaming-Optionen gespeichert', 'success');
    } catch (err) {
      onNotify(`Speichern fehlgeschlagen: ${(err as Error).message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-zinc-100 flex items-center gap-2">
          <AudioWaveform className="h-5 w-5 text-rose-400" />
          Audio- & Streaming-Pipeline
        </h2>
        <p className="text-xs text-zinc-400 mt-0.5">
          Wähle zwischen nahtlosem Gapless-Streaming oder ressourcenschonendem Track-basiertem Streaming.
        </p>
      </div>

      {/* Prominent Mode Switcher */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => setMode('continuous')}
          className={`rounded-2xl border p-5 text-left transition ${
            mode === 'continuous'
              ? 'border-rose-500 bg-rose-500/10 shadow-sm shadow-rose-900/30'
              : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <Sparkles className="h-4 w-4 text-rose-400" />
              Ohne Pausen (Continuous Stream)
            </span>
            {mode === 'continuous' && <CheckCircle2 className="h-5 w-5 text-rose-400" />}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Dauerhafter HTTP-Endpunkt mit internem PCM-Mixer. Der Denon verbindet sich einmalig; Titelwechsel,
            Skip und Seek laufen ohne Pufferpause weiter. Bei Pause wird Stille eingespeist.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setMode('standard')}
          className={`rounded-2xl border p-5 text-left transition ${
            mode === 'standard'
              ? 'border-rose-500 bg-rose-500/10 shadow-sm shadow-rose-900/30'
              : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <Zap className="h-4 w-4 text-amber-400" />
              Standard (Track-basiert)
            </span>
            {mode === 'standard' && <CheckCircle2 className="h-5 w-5 text-rose-400" />}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Pro Titel wird eine eigene Stream-URL an HEOS übergeben. Geringste CPU-Last im Leerlauf und direktes
            Seeking, jedoch ca. 1–2 Sekunden Pufferpause beim Titelwechsel.
          </p>
        </button>
      </div>

      {/* Codec Selection */}
      <div>
        <label className="block text-xs font-medium text-zinc-300 mb-2.5 uppercase tracking-wide">
          Ausgabeformat (Codec)
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {CODECS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCodec(item.id)}
              className={`rounded-xl border p-4 text-left transition ${
                codec === item.id
                  ? 'border-rose-500 bg-rose-500/10'
                  : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-zinc-100">{item.title}</span>
                <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                  {item.badge}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-zinc-400">{item.subtitle}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Pre-Fetch Toggle */}
      <label className="flex items-start justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-950 p-4 cursor-pointer">
        <div>
          <div className="text-sm font-medium text-zinc-100">Nächsten Track vorab laden (Pre-Fetch)</div>
          <div className="text-xs text-zinc-400 mt-0.5">
            Löst die yt-dlp-Stream-URL des nächsten Songs in der Queue bereits während der laufenden Wiedergabe auf,
            um Übergangsverzögerungen zu eliminieren.
          </div>
        </div>
        <input
          type="checkbox"
          checked={prefetchNext}
          onChange={(e) => setPrefetchNext(e.target.checked)}
          className="mt-1 h-4 w-4 rounded accent-rose-500"
        />
      </label>

      <div className="flex justify-end">
        <button
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50 transition"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Speichere...' : 'Audio-Einstellungen speichern'}
        </button>
      </div>
    </div>
  );
}
