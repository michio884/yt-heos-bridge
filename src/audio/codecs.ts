import type { AudioCodec } from '../config/configStore.js';

export interface CodecProfile {
  codec: AudioCodec;
  extension: string;
  mimeType: string;
  ffmpegArgs: string[];
  label: string;
}

export const PCM_SAMPLE_RATE = 44100;
export const PCM_CHANNELS = 2;
export const PCM_BYTES_PER_SAMPLE = 2; // s16le
export const PCM_BYTES_PER_SECOND = PCM_SAMPLE_RATE * PCM_CHANNELS * PCM_BYTES_PER_SAMPLE; // 176400
export const PCM_TICK_MS = 100;
export const PCM_CHUNK_BYTES = (PCM_BYTES_PER_SECOND * PCM_TICK_MS) / 1000; // 17640

export const CODEC_PROFILES: Record<AudioCodec, CodecProfile> = {
  flac: {
    codec: 'flac',
    extension: 'flac',
    mimeType: 'audio/flac',
    ffmpegArgs: ['-c:a', 'flac', '-compression_level', '1', '-f', 'flac'],
    label: 'FLAC (Verlustfrei)',
  },
  mp3: {
    codec: 'mp3',
    extension: 'mp3',
    mimeType: 'audio/mpeg',
    ffmpegArgs: ['-c:a', 'libmp3lame', '-b:a', '320k', '-f', 'mp3'],
    label: 'MP3 (320 kbps)',
  },
  aac: {
    codec: 'aac',
    extension: 'aac',
    mimeType: 'audio/aac',
    ffmpegArgs: ['-c:a', 'aac', '-b:a', '256k', '-f', 'adts'],
    label: 'AAC (256 kbps)',
  },
};

export function getCodecProfile(codec: AudioCodec): CodecProfile {
  return CODEC_PROFILES[codec] ?? CODEC_PROFILES.flac;
}
