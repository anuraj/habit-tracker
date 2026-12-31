import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

function setup(windows: { url: string; focus: ReturnType<typeof vi.fn> }[] = []) {
  let handler: (event: { action: string; notification: { close: () => void; data?: unknown }; waitUntil: (work: Promise<void>) => void }) => void = () => {};
  const openWindow = vi.fn().mockResolvedValue(undefined);
  const self = {
    registration: { scope: 'https://example.com/habit-tracker/' },
    clients: { matchAll: vi.fn().mockResolvedValue(windows), openWindow },
    addEventListener: (_name: string, callback: typeof handler) => { handler = callback; },
  };
  class Channel {
    port1 = { onmessage: () => {}, close: vi.fn() };
    port2 = { reply: () => this.port1.onmessage() };
  }
  runInNewContext(readFileSync('public/notification-worker.js', 'utf8'), { self, URL, MessageChannel: Channel, setTimeout, clearTimeout, console });
  async function click(action: string, data?: unknown) {
    let task: Promise<void> | undefined;
    const close = vi.fn();
    handler({ action, notification: { close, data }, waitUntil: work => { task = work; } });
    await task;
    return close;
  }
  return { click, openWindow };
}
describe('notification click handler', () => {
  it('dismisses without opening the app', async () => {
    const worker = setup();
    expect(await worker.click('dismiss')).toHaveBeenCalledOnce();
    expect(worker.openWindow).not.toHaveBeenCalled();
  });
  it('opens the app with the right check-in action and preserves old notifications', async () => {
    const worker = setup();
    await worker.click('check-in', { habitId: 'read & write', day: '2026-12-30' });
    const url = new URL(worker.openWindow.mock.calls[0][0]);
    expect(url.searchParams.get('reminderHabit')).toBe('read & write');
    expect(url.searchParams.get('reminderAction')).toBe('check-in');
    await worker.click('', undefined);
    expect(worker.openWindow).toHaveBeenLastCalledWith('https://example.com/habit-tracker/');
  });
  it('focuses an existing app and sends notification details', async () => {
    const postMessage = vi.fn((_message, ports) => ports[0].reply());
    const window = { url: 'https://example.com/habit-tracker/', focus: vi.fn().mockResolvedValue({ postMessage }) };
    const worker = setup([window]);
    await worker.click('', { habitId: 'read', day: '2026-12-30' });
    expect(window.focus).toHaveBeenCalledOnce();
    expect(postMessage.mock.calls[0][0].url).toContain('reminderAction=open');
    expect(worker.openWindow).not.toHaveBeenCalled();
  });
});
