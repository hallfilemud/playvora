import { absolutize, getJSON, trimSlash } from './http';
import { AudioSource, Backend, BackendError, SearchPage, StreamInfo, Track, chain } from './types';

// Piped API — https://docs.piped.video/docs/api-documentation/
// Responses are typed loosely on purpose: instances run different versions.

type PipedItem = {
  url?: string;
  type?: string;
  title?: string;
  thumbnail?: string;
  uploaderName?: string;
  duration?: number;
  views?: number;
  uploadedDate?: string | null;
  isShort?: boolean;
};

type PipedStream = {
  url: string;
  mimeType?: string;
  format?: string;
  quality?: string;
  videoOnly?: boolean;
  bitrate?: number;
  height?: number;
  codec?: string | null;
  audioTrackType?: string | null;
};

type PipedStreams = {
  title: string;
  uploader: string;
  thumbnailUrl: string;
  duration: number;
  views?: number;
  hls?: string | null;
  livestream?: boolean;
  audioStreams?: PipedStream[];
  videoStreams?: PipedStream[];
  relatedStreams?: PipedItem[];
  error?: string;
  message?: string;
};

function idFromUrl(url = '') {
  const m = url.match(/[?&]v=([\w-]{11})/) || url.match(/\/([\w-]{11})(?:$|[?&])/);
  return m ? m[1] : '';
}

function toItem(base: string, it: PipedItem): Track | null {
  const id = idFromUrl(it.url);
  if (!id || (it.type && it.type !== 'stream')) return null;
  return {
    id,
    title: it.title ?? 'Untitled',
    channel: it.uploaderName ?? '',
    // Piped sends -1 both for live streams and (in related lists) for unknown
    // lengths. Live items have no upload date, so use that to tell them apart.
    durationSec: (it.duration ?? 0) > 0 ? it.duration! : it.uploadedDate ? 0 : -1,
    thumbnail: absolutize(base, it.thumbnail),
    views: it.views,
    published: it.uploadedDate ?? undefined,
  };
}

const isAacAudio = (s: PipedStream) =>
  (s.mimeType ?? '').startsWith('audio/mp4') || (s.format ?? '').toUpperCase() === 'M4A';
const isMp4 = (s: PipedStream) => (s.mimeType ?? '').includes('video/mp4');
const isLbry = (s: PipedStream) => /lbry/i.test(s.quality ?? '');

/**
 * Best audio an iPhone can decode, best first:
 * 1. Dedicated AAC (m4a) track, highest bitrate, original language
 * 2. Live HLS
 * 3. The sound of YouTube's combined 360p stream (AAC ~96 kbps)
 * Opus/WebM tracks are skipped — AVPlayer can't play them.
 */
function pickAudio(data: PipedStreams, base: string): AudioSource | undefined {
  const all = (data.audioStreams ?? []).filter((s) => s.url && isAacAudio(s));
  const hasOriginal = all.some((s) => s.audioTrackType === 'ORIGINAL');
  const aac = all
    .filter((s) => (hasOriginal ? s.audioTrackType === 'ORIGINAL' : true))
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))
    .map<AudioSource>((s) => {
      const kbps = s.bitrate ? Math.round(s.bitrate / 1000) : undefined;
      return {
        uri: s.url,
        kind: 'progressive',
        codec: 'AAC',
        kbps,
        tier: (kbps ?? 0) >= 120 ? 'best' : 'standard',
        label: kbps ? `AAC ${kbps} kbps` : 'AAC',
      };
    });

  const live: AudioSource | undefined =
    data.livestream && data.hls
      ? { uri: absolutize(base, data.hls), kind: 'hls', codec: 'AAC', tier: 'live', label: 'Live' }
      : undefined;

  const muxed = (data.videoStreams ?? [])
    .filter((s) => s.url && !s.videoOnly && isMp4(s) && !isLbry(s))
    .sort((a, b) => (parseInt(a.quality ?? '0', 10) || 0) - (parseInt(b.quality ?? '0', 10) || 0))[0]; // smallest = least data
  const fromVideo: AudioSource | undefined = muxed
    ? { uri: muxed.url, kind: 'progressive', codec: 'AAC', kbps: 96, tier: 'fromVideo', label: 'AAC ~96 kbps' }
    : undefined;

  return chain([...aac.slice(0, 2), live, fromVideo]);
}

export function createPiped(instance: string): Backend {
  const base = trimSlash(instance);
  return {
    kind: 'piped',
    base,

    async search(query, next): Promise<SearchPage> {
      const q = encodeURIComponent(query);
      const url = next
        ? `${base}/nextpage/search?nextpage=${encodeURIComponent(next)}&q=${q}&filter=videos`
        : `${base}/search?q=${q}&filter=videos`;
      const data = await getJSON<{ items?: PipedItem[]; nextpage?: string | null }>(url);
      const items = (data.items ?? [])
        .filter((i) => !i.isShort)
        .map((i) => toItem(base, i))
        .filter(Boolean) as Track[];
      return { items, next: data.nextpage ?? null };
    },

    async suggestions(query) {
      const data = await getJSON<string[] | unknown>(
        `${base}/suggestions?query=${encodeURIComponent(query)}`,
        4000,
      );
      return Array.isArray(data) ? (data as string[]).slice(0, 6) : [];
    },

    async streams(id): Promise<StreamInfo> {
      const data = await getJSON<PipedStreams>(`${base}/streams/${id}`, 12000);
      if (data.error || data.message) {
        const msg = data.message || data.error || '';
        throw new BackendError(
          /not a bot|LOGIN_REQUIRED|blocked/i.test(msg)
            ? 'YouTube is blocking this server right now'
            : msg.split('\n')[0].replace(/^[\w.]+Exception:\s*/, '').slice(0, 140) || 'Track unavailable',
          base,
        );
      }
      const audio = pickAudio(data, base);
      if (!audio) throw new BackendError('No audio stream an iPhone can play', base);
      return {
        item: {
          id,
          title: data.title,
          channel: data.uploader,
          durationSec: data.livestream ? -1 : data.duration,
          thumbnail: absolutize(base, data.thumbnailUrl),
          views: data.views,
        },
        audio,
        isLive: !!data.livestream,
        related: (data.relatedStreams ?? [])
          .map((i) => toItem(base, i))
          .filter(Boolean)
          .slice(0, 20) as Track[],
      };
    },
  };
}

// Community-maintained list of public Piped API servers.
export async function discoverPipedInstances(): Promise<string[]> {
  try {
    const list = await getJSON<{ api_url: string; up_to_date?: boolean }[]>(
      'https://piped-instances.kavin.rocks/',
      5000,
    );
    return list
      .filter((i) => i.api_url)
      .sort((a, b) => Number(!!b.up_to_date) - Number(!!a.up_to_date))
      .map((i) => trimSlash(i.api_url));
  } catch {
    return [];
  }
}
