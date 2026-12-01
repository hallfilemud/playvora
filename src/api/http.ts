import { BackendError } from './types';

export async function getJSON<T>(url: string, timeoutMs = 9000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new BackendError(`Server answered ${res.status}`, hostOf(url));
    }
    const text = await res.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new BackendError('Server sent something that isn’t JSON', hostOf(url));
    }
  } catch (e) {
    if (e instanceof BackendError) throw e;
    if ((e as Error)?.name === 'AbortError') {
      throw new BackendError('Server took too long to answer', hostOf(url));
    }
    throw new BackendError('Couldn’t reach the server', hostOf(url));
  } finally {
    clearTimeout(timer);
  }
}

export function hostOf(url: string) {
  return url.replace(/^https?:\/\//, '').split('/')[0];
}

export function trimSlash(url: string) {
  return url.trim().replace(/\/+$/, '');
}

export function absolutize(base: string, url?: string | null) {
  if (!url) return '';
  if (url.startsWith('//')) return `https:${url}`;
  if (url.startsWith('/')) return `${base}${url}`;
  return url;
}
