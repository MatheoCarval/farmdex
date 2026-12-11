import { describe, expect, it } from 'vitest';
import { httpGet, RateLimiter, type FetchLike } from './http.ts';
import { readUnityObjects, unwrapArrays } from './unity.ts';

describe('unwrapArrays', () => {
  it('replaces nested {Array: [...]} wrappers', () => {
    expect(unwrapArrays({ a: { Array: [1, { b: { Array: [2] } }] }, c: 3 })).toEqual({
      a: [1, { b: [2] }],
      c: 3,
    });
  });

  it('leaves objects that merely contain an Array key among others', () => {
    expect(unwrapArrays({ Array: [1], other: true })).toEqual({ Array: [1], other: true });
  });
});

describe('readUnityObjects', () => {
  it('keeps only the requested classes', () => {
    const doc = {
      references: {
        RefIds: [
          { type: { class: 'ItemData' }, data: { id: 1, ids: { Array: [2] } } },
          { type: { class: 'EffectInstanceDice' }, data: { effectId: 9 } },
        ],
      },
    };
    expect(readUnityObjects(doc, ['ItemData'])).toEqual([{ id: 1, ids: [2] }]);
  });

  it('rejects documents without references', () => {
    expect(() => readUnityObjects({}, ['ItemData'])).toThrow(/RefIds/);
  });
});

describe('RateLimiter', () => {
  it('spaces consecutive calls by the minimum interval', async () => {
    let clock = 0;
    const sleeps: number[] = [];
    const limiter = new RateLimiter(
      1000,
      () => clock,
      async (ms) => {
        sleeps.push(ms);
        clock += ms;
      },
    );
    await limiter.wait();
    await limiter.wait();
    clock += 300;
    await limiter.wait();
    expect(sleeps).toEqual([1000, 700]);
  });
});

describe('httpGet', () => {
  it('retries server errors, not client errors', async () => {
    let calls = 0;
    const flaky: FetchLike = async () => {
      calls++;
      return calls === 1 ? new Response('busy', { status: 503 }) : new Response('{"ok":1}');
    };
    const res = await httpGet('https://example.invalid', { fetchImpl: flaky, retries: 2 });
    expect(await res.json()).toEqual({ ok: 1 });
    expect(calls).toBe(2);

    calls = 0;
    const refused: FetchLike = async () => {
      calls++;
      return new Response('bad', { status: 400 });
    };
    await expect(httpGet('https://example.invalid', { fetchImpl: refused })).rejects.toThrow(
      /HTTP 400/,
    );
    expect(calls).toBe(1);
  });
});
