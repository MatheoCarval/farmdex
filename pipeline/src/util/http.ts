import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { USER_AGENT } from '../config.ts';

/** Spaces calls so that two consecutive `wait()` resolve at least `minIntervalMs` apart. */
export class RateLimiter {
  private next = 0;
  private readonly minIntervalMs: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(
    minIntervalMs: number,
    now: () => number = Date.now,
    sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {
    this.minIntervalMs = minIntervalMs;
    this.now = now;
    this.sleep = sleep;
  }

  async wait(): Promise<void> {
    const now = this.now();
    const at = Math.max(now, this.next);
    this.next = at + this.minIntervalMs;
    if (at > now) await this.sleep(at - now);
  }
}

export class HttpError extends Error {
  readonly status: number;
  readonly body: string;
  constructor(url: string, status: number, body: string) {
    super(`HTTP ${status} for ${url}: ${body.slice(0, 200)}`);
    this.status = status;
    this.body = body;
  }
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

interface RequestOptions {
  fetchImpl?: FetchLike;
  retries?: number;
  timeoutMs?: number;
  limiter?: RateLimiter;
}

/** GET with User-Agent, timeout and retries on network errors, 429 and 5xx (exponential backoff). */
export async function httpGet(url: string, options: RequestOptions = {}): Promise<Response> {
  const { fetchImpl = fetch, retries = 3, timeoutMs = 60_000, limiter } = options;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    await limiter?.wait();
    try {
      const res = await fetchImpl(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json, */*' },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });
      if (res.ok) return res;
      const body = await res.text();
      lastError = new HttpError(url, res.status, body);
      if (res.status !== 429 && res.status < 500) throw lastError;
    } catch (error) {
      if (error instanceof HttpError && error.status !== 429 && error.status < 500) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

export async function getJson(url: string, options: RequestOptions = {}): Promise<unknown> {
  const res = await httpGet(url, options);
  return res.json();
}

/** Streams a URL to `dest` through a temporary file, so an interrupted download leaves nothing. */
export async function downloadFile(
  url: string,
  dest: string,
  options: RequestOptions = {},
): Promise<void> {
  await mkdir(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.part`;
  const res = await httpGet(url, { timeoutMs: 15 * 60_000, ...options });
  if (!res.body) throw new Error(`Empty body for ${url}`);
  try {
    await pipeline(
      Readable.fromWeb(res.body as unknown as WebReadableStream<Uint8Array>),
      createWriteStream(tmp),
    );
    await rename(tmp, dest);
  } catch (error) {
    await rm(tmp, { force: true });
    throw error;
  }
}
