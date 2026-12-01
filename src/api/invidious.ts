import { absolutize, getJSON, trimSlash } from './http';
import { AudioSource, Backend, BackendError, SearchPage, StreamInfo, Track, chain } from './types';

// Invidious API — https://docs.invidious.io/api/
// `local=true` makes the instance proxy the media, so googlevideo never sees your IP.

type Thumb = { quality?: string; url: string; width?: number };

type IvVideo = {
  type?: string;
  videoId: string;
  title: string;
  author: string;
  lengthSeconds: number;
  viewCount?: number;
  publishedText?: string;
  videoThumbnails?: Thumb[];
  liveNow?: boolean;
};

type IvFormat = {
  url: string;
  type?: string;
  container?: string;
  resolution?: string;
  bitrate?: string | number;
  audioTrack?: { id?: string; displayName?: string };
};

type IvDetails = IvVideo & {
  hlsUrl?: string;
  formatStreams?: IvFormat[];
  adaptiveFormats?: IvFormat[];
  recommendedVideos?: IvVideo[];
  error?: string;
};

function thumb(base: string, thumbs?: Thumb[]) {
  if (!thumbs?.length) return '';
  const pref = ['high', 'medium', 'sddefault', 'default'];
  const t = pref.map((q) => thumbs.find((x) => x.quality === q)).find(Boolean) ?? thumbs[0];
  return absolutize(base, t.url);
}

function toItem(base: string, v: IvVideo): Track {
  return {
    id: v.videoId,
    title: v.title,
    channel: v.author,
    durationSec: v.liveNow ? -1 : v.lengthSeconds,
    thumbnail: thumb(base, v.videoThumbnails),
    views: v.viewCount,
    published: v.publishedText,
  };
}

export function createInvidious(instance: string): Backend {
  const base = trimSlash(instance);
  return {
    kind: 'invidious',
    base,

    async search(query, next): Promise<SearchPage> {
      const page = next ? Number(next) : 1;
      const data = await getJSON<IvVideo[]>(
        `${base}/api/v1/search?q=${encodeURIComponent(query)}&type=video&page=${page}`,
      );
      const items = (Array.isArray(data) ? data : [])
        .filter((v) => (v.type ?? 'video') === 'video' && v.videoId)
        .map((v) => toItem(base, v));
      return { items, next: items.length ? String(page + 1) : null };
    },

    async suggestions(query) {
      const data = await getJSON<{ suggestions?: string[] }>(
        `${base}/api/v1/search/suggestions?q=${encodeURIComponent(query)}`,
        4000,
      );
      return (data.suggestions ?? []).slice(0, 6).map(decodeEntities);
    },

    async streams(id): Promise<StreamInfo> {
      const d = await getJSON<IvDetails>(`${base}/api/v1/videos/${id}?local=true`, 12000);
      if (d.error) throw new BackendError(d.error, base);

      const aac = (d.adaptiveFormats ?? [])
        .filter((f) => (f.type ?? '').startsWith('audio/mp4') && f.url)
        // Prefer the default/original track when a video has dubbed audio
        .filter((f, _, all) => (all.some((x) => /original/i.test(x.audioTrack?.displayName ?? '')) ? /original/i.test(f.audioTrack?.displayName ?? '') : true))
        .sort((a, b) => Number(b.bitrate ?? 0) - Number(a.bitrate ?? 0))
        .map<AudioSource>((f) => {
          const kbps = f.bitrate ? Math.round(Number(f.bitrate) / 1000) : undefined;
          return {
            uri: absolutize(base, f.url),
            kind: 'progressive',
            codec: 'AAC',
            kbps,
            tier: (kbps ?? 0) >= 120 ? 'best' : 'standard',
            label: kbps ? `AAC ${kbps} kbps` : 'AAC',
          };
        });

      const live: AudioSource | undefined =
        d.liveNow && d.hlsUrl
          ? { uri: absolutize(base, d.hlsUrl), kind: 'hls', codec: 'AAC', tier: 'live', label: 'Live' }
          : undefined;

      const muxed = (d.formatStreams ?? []).find((f) => (f.type ?? f.container ?? '').includes('mp4') && f.url);
      const fromVideo: AudioSource | undefined = muxed
        ? { uri: absolutize(base, muxed.url), kind: 'progressive', codec: 'AAC', kbps: 96, tier: 'fromVideo', label: 'AAC ~96 kbps' }
        : undefined;

      const audio = chain([...aac.slice(0, 2), live, fromVideo]);
      if (!audio) throw new BackendError('No audio stream an iPhone can play', base);

      return {
        item: toItem(base, d),
        audio,
        isLive: !!d.liveNow,
        related: (d.recommendedVideos ?? []).slice(0, 20).map((v) => toItem(base, v)),
      };
    },
  };
}

function decodeEntities(s: string) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}
