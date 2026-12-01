import { createInvidious } from './invidious';
import { createPiped, discoverPipedInstances } from './piped';
import { Backend, BackendError, SearchPage, StreamInfo } from './types';

export * from './types';

export type SourceSetting =
  | { mode: 'auto' }
  | { mode: 'piped'; url: string }
  | { mode: 'invidious'; url: string };

// Public servers seen working in 2026. They come and go — Auto mode also pulls
// the live community list, and a self-hosted server is always the most reliable.
export const DEFAULT_PIPED = [
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.adminforge.de',
  'https://api.piped.yt',
  'https://pipedapi.drgns.space',
  'https://piped-api.privacy.com.de',
];

const MAX_ATTEMPTS = 6;
const STAGGER_MS = 1200;
const SETTLE_MS = 2500;

class SourceManager {
  private setting: SourceSetting = { mode: 'auto' };
  private lastGood: Backend | null = null;
  private discovered: string[] | null = null;
  onWorkingServer?: (base: string) => void;

  configure(setting: SourceSetting, lastGoodUrl?: string | null) {
    this.setting = setting;
    this.lastGood =
      setting.mode === 'auto'
        ? lastGoodUrl
          ? createPiped(lastGoodUrl)
          : null
        : setting.mode === 'piped'
          ? createPiped(setting.url)
          : createInvidious(setting.url);
  }

  get current() {
    return this.lastGood;
  }

  private discovering = false;
  /** Fetch the live community server list in the background; used from the next request on. */
  private discover() {
    if (this.discovered !== null || this.discovering) return;
    this.discovering = true;
    discoverPipedInstances()
      .then((list) => (this.discovered = list))
      .finally(() => (this.discovering = false));
  }

  private async candidates(): Promise<Backend[]> {
    if (this.setting.mode === 'piped') return [createPiped(this.setting.url)];
    if (this.setting.mode === 'invidious') return [createInvidious(this.setting.url)];
    this.discover();
    const urls = [this.lastGood?.base, ...DEFAULT_PIPED, ...(this.discovered ?? [])].filter(
      (u, i, all): u is string => !!u && all.indexOf(u) === i,
    );
    return urls.slice(0, MAX_ATTEMPTS + 4).map(createPiped);
  }

  /**
   * Staggered race: start the best-known server, then start the next one every
   * STAGGER_MS if nothing has answered yet, so one dead server costs ~1 second
   * instead of a full timeout.
   *
   * `isIdeal` lets a caller prefer better answers: a merely acceptable answer is
   * held for up to SETTLE_MS while other servers get a chance to beat it.
   */
  private async run<T>(
    fn: (b: Backend) => Promise<T>,
    accept?: (r: T) => boolean,
    isIdeal?: (r: T) => boolean,
  ): Promise<T> {
    const list = (await this.candidates()).slice(0, MAX_ATTEMPTS);
    let lastError: unknown = null;

    const winner = await new Promise<{ result: T; backend: Backend } | null>((resolve) => {
      if (!list.length) return resolve(null);
      let nextIndex = 0;
      let finished = 0;
      let settled = false;
      let held: { result: T; backend: Backend } | null = null;
      let holdTimer: ReturnType<typeof setTimeout> | null = null;
      const timers: ReturnType<typeof setTimeout>[] = [];

      const finish = (value: { result: T; backend: Backend } | null) => {
        if (settled) return;
        settled = true;
        timers.forEach(clearTimeout);
        if (holdTimer) clearTimeout(holdTimer);
        resolve(value);
      };

      const onDone = () => {
        if (++finished === list.length) finish(held);
        else launchNext(); // don't wait for the timer, try another now
      };

      // Each call starts the next server that hasn't been tried yet.
      const launchNext = () => {
        if (settled || nextIndex >= list.length) return;
        const backend = list[nextIndex++];
        fn(backend)
          .then((result) => {
            if (accept && !accept(result)) throw new BackendError('Empty answer', backend.base);
            if (!isIdeal || isIdeal(result)) return finish({ result, backend });
            if (!held) {
              held = { result, backend };
              holdTimer = setTimeout(() => finish(held), SETTLE_MS);
            }
            onDone();
          })
          .catch((e) => {
            lastError = e;
            onDone();
          });
      };

      launchNext();
      for (let i = 1; i < list.length; i++) timers.push(setTimeout(launchNext, i * STAGGER_MS));
    });

    if (winner) {
      if (this.lastGood?.base !== winner.backend.base) {
        this.lastGood = winner.backend;
        this.onWorkingServer?.(winner.backend.base);
      }
      return winner.result;
    }
    if (this.setting.mode !== 'auto') {
      throw new BackendError(
        `Your server didn’t answer (${(lastError as Error)?.message ?? 'unknown error'}). Check the address in Settings.`,
      );
    }
    throw new BackendError(
      'None of the public servers answered. They get blocked often. Try again in a minute, or add your own server in Settings.',
    );
  }

  search(query: string, next?: string | null): Promise<SearchPage> {
    // Paging tokens belong to the server that issued them, so don't fail over mid-list.
    if (next && this.lastGood) return this.lastGood.search(query, next);
    return this.run((b) => b.search(query), (r) => r.items.length > 0);
  }

  async suggestions(query: string): Promise<string[]> {
    try {
      if (this.lastGood) return await this.lastGood.suggestions(query);
      return await this.run((b) => b.suggestions(query));
    } catch {
      return [];
    }
  }

  /** Prefers a server that offers a dedicated full-quality audio track. */
  streams(id: string): Promise<StreamInfo> {
    return this.run(
      (b) => b.streams(id),
      undefined,
      (r) => r.audio.tier === 'best' || r.audio.tier === 'live',
    );
  }

  /** Used by Settings to check a server before saving it. */
  async test(setting: Exclude<SourceSetting, { mode: 'auto' }>) {
    const b = setting.mode === 'piped' ? createPiped(setting.url) : createInvidious(setting.url);
    const r = await b.search('music');
    if (!r.items.length) throw new BackendError('Server answered but returned no results');
    return r.items.length;
  }
}

export const yt = new SourceManager();
