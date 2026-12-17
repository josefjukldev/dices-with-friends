// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { keepAwake } from '../../src/platform/wakeLock';

describe('wake lock (B-04)', () => {
  it('asks again after the browser released it and the app is visible again', async () => {
    const listeners: (() => void)[] = [];
    const request = vi.fn(async () => {
      const s = { release: vi.fn(async () => undefined), addEventListener: (_t: string, cb: () => void) => void listeners.push(cb) };
      return s;
    });
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    await keepAwake(true);
    expect(request).toHaveBeenCalledTimes(1);
    listeners[0]!(); // the page was hidden: the browser took the lock away
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(2);
    await keepAwake(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(2);
  });
});
