import { describe, expect, it } from 'vitest';
import { dateKey, generateDaily, nextStreak, previousDateKey, seedFromDateKey } from '../../src/core/daily';

describe('daily tower seed', () => {
    it('same date produces the same challenge', () => {
        const d = new Date(Date.UTC(2026, 10, 11));
        const a = generateDaily(d);
        const b = generateDaily(d);
        expect(a).toEqual(b);
        expect(a.date).toBe('2026-11-11');
        expect(seedFromDateKey(a.date)).toBe(a.seed);
    });

    it('different dates differ', () => {
        const a = generateDaily(new Date(Date.UTC(2026, 10, 11)));
        const b = generateDaily(new Date(Date.UTC(2026, 10, 12)));
        expect(a.seed).not.toBe(b.seed);
    });

    it('streak increments across consecutive days', () => {
        const today = dateKey(new Date(Date.UTC(2026, 10, 12)));
        const yesterday = previousDateKey(today);
        expect(nextStreak({ date: yesterday, streak: 3 }, today, true)).toEqual({
            date: today,
            streak: 4,
        });
        expect(nextStreak({ date: '2026-10-01', streak: 3 }, today, true).streak).toBe(1);
    });
});
