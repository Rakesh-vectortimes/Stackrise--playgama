import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('progress storage', () => {
    beforeEach(() => {
        vi.resetModules();
        const mem = new Map<string, string>();
        vi.stubGlobal('localStorage', {
            getItem: (k: string) => mem.get(k) ?? null,
            setItem: (k: string, v: string) => {
                mem.set(k, v);
            },
            removeItem: (k: string) => {
                mem.delete(k);
            },
        });
        vi.stubGlobal('window', globalThis);
    });

    it('persists best score and shards locally', async () => {
        const progress = await import('../../src/game/progress');
        await progress.hydrateProgress();
        progress.setBestEndless(12);
        progress.addShards(5);
        expect(progress.getProgress().bestEndless).toBe(12);
        expect(progress.getProgress().shards).toBe(5);
        progress.resetProgress();
        expect(progress.getProgress().bestEndless).toBe(0);
        expect(progress.getProgress().shards).toBe(0);
    });

    it('hydrate does not hang when remote never resolves', async () => {
        const progress = await import('../../src/game/progress');
        progress.useRemoteStore({
            get: () => new Promise(() => {
                /* never */
            }),
            set: async () => undefined,
        });
        const started = Date.now();
        await progress.hydrateProgress();
        expect(Date.now() - started).toBeLessThan(3500);
    });
});
