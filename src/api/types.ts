export type Track = {
  id: string;
  title: string;
  channel: string;
  durationSec: number; // -1 = live, 0 = unknown
  thumbnail: string;
  views?: number;
  published?: string;
};

/** Kept for older imports */
export type VideoItem = Track;

/**
 * How good the audio is:
 * - best: dedicated AAC audio track at ~128 kbps or more (the top quality YouTube offers iPhones)
 * - standard: dedicated AAC track below that
 * - fromVideo: no audio-only track was offered, so we play the sound of the combined stream
 */
export type AudioTier = 'best' | 'standard' | 'fromVideo' | 'live';

export type AudioSource = {
  uri: string;
  kind: 'hls' | 'progressive';
  codec: string; // "AAC"
  kbps?: number;
  tier: AudioTier;
  label: string; // e.g. "AAC 128 kbps"
  fallback?: AudioSource; // tried automatically if this one fails to load
};

export type StreamInfo = {
  item: Track;
  audio: AudioSource;
  related: Track[];
  isLive: boolean;
};

export type SearchPage = {
  items: Track[];
  next?: string | null;
};

export interface Backend {
  readonly kind: 'piped' | 'invidious';
  readonly base: string;
  search(query: string, next?: string | null): Promise<SearchPage>;
  suggestions(query: string): Promise<string[]>;
  streams(id: string): Promise<StreamInfo>;
}

export class BackendError extends Error {
  constructor(message: string, public readonly instance?: string) {
    super(message);
  }
}

/** Link the candidates into a fallback chain, best first. */
export function chain(sources: (AudioSource | undefined)[]): AudioSource | undefined {
  const list = sources.filter((s, i, all): s is AudioSource => !!s && all.findIndex((x) => x?.uri === s.uri) === i);
  for (let i = list.length - 2; i >= 0; i--) list[i] = { ...list[i], fallback: list[i + 1] };
  return list[0];
}
