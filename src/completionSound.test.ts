import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareCompletionSound } from './completionSound';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('check-in sound', () => {
  it('plays only after a successful completion and closes when finished', async () => {
    const oscillator = { type: '', frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: () => {} };
    const gain = { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
    const context = { state: 'running', currentTime: 1, destination: {}, createOscillator: vi.fn(() => oscillator), createGain: vi.fn(() => gain), close: vi.fn().mockResolvedValue(undefined) };
    vi.stubGlobal('window', { AudioContext: function () { return context; } });

    const finish = prepareCompletionSound();
    expect(oscillator.start).not.toHaveBeenCalled();
    finish(true);
    await vi.waitFor(() => expect(oscillator.start).toHaveBeenCalledOnce());
    oscillator.onended();
    expect(context.close).toHaveBeenCalledOnce();
  });

  it('closes without playing for an undo or failed save', async () => {
    const context = { state: 'running', close: vi.fn().mockResolvedValue(undefined), createOscillator: vi.fn() };
    vi.stubGlobal('window', { AudioContext: function () { return context; } });
    prepareCompletionSound()(false);
    await vi.waitFor(() => expect(context.close).toHaveBeenCalledOnce());
    expect(context.createOscillator).not.toHaveBeenCalled();
  });

  it('does not throw when audio is unavailable or cannot be started', () => {
    vi.stubGlobal('window', {});
    expect(() => prepareCompletionSound()(true)).not.toThrow();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('window', { AudioContext: function () { throw new Error('blocked'); } });
    expect(() => prepareCompletionSound()(true)).not.toThrow();
    expect(warn).toHaveBeenCalledOnce();
  });
});
