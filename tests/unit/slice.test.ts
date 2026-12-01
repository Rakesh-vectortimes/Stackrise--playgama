import { describe, expect, it } from 'vitest';
import { perfectTolerance, sliceBlock, intervalOverlap } from '../../src/core/slice';
import type { BlockRect } from '../../src/core/types';

const base: BlockRect = { x: 0, z: 0, sizeX: 1, sizeZ: 1 };

describe('intervalOverlap', () => {
    it('returns positive overlap', () => {
        expect(intervalOverlap(0, 1, 0.5, 1.5)).toBeCloseTo(0.5);
    });
    it('returns 0 when separated', () => {
        expect(intervalOverlap(0, 1, 2, 3)).toBe(0);
    });
});

describe('sliceBlock X axis', () => {
    it('keeps overlap and emits a cut piece on overhang', () => {
        const moving: BlockRect = { x: 0.25, z: 0, sizeX: 1, sizeZ: 1 };
        const result = sliceBlock(moving, base, 'x', 0);
        expect(result.ok).toBe(true);
        expect(result.placed!.sizeX).toBeCloseTo(0.75);
        expect(result.placed!.x).toBeCloseTo(0.125);
        expect(result.cut).not.toBeNull();
        expect(result.cut!.rect.sizeX).toBeCloseTo(0.25);
        expect(result.perfect).toBe(false);
    });

    it('game over when no overlap', () => {
        const moving: BlockRect = { x: 2, z: 0, sizeX: 1, sizeZ: 1 };
        const result = sliceBlock(moving, base, 'x', 0);
        expect(result.ok).toBe(false);
        expect(result.placed).toBeNull();
    });

    it('snaps perfect when within tolerance', () => {
        const tol = perfectTolerance(1, 0);
        const moving: BlockRect = { x: tol * 0.5, z: 0, sizeX: 1, sizeZ: 1 };
        const result = sliceBlock(moving, base, 'x', 0);
        expect(result.perfect).toBe(true);
        expect(result.placed!.x).toBe(0);
        expect(result.placed!.sizeX).toBe(1);
        expect(result.cut).toBeNull();
    });
});

describe('sliceBlock Z axis', () => {
    it('slices on Z the same way', () => {
        const moving: BlockRect = { x: 0, z: -0.2, sizeX: 1, sizeZ: 1 };
        const result = sliceBlock(moving, base, 'z', 0);
        expect(result.ok).toBe(true);
        expect(result.placed!.sizeZ).toBeCloseTo(0.8);
        expect(result.cut!.axis).toBe('z');
    });

    it('misses on Z with no overlap', () => {
        const moving: BlockRect = { x: 0, z: -1.5, sizeX: 1, sizeZ: 1 };
        expect(sliceBlock(moving, base, 'z', 5).ok).toBe(false);
    });
});

describe('perfectTolerance', () => {
    it('shrinks with height but stays above the floor', () => {
        const early = perfectTolerance(1, 0);
        const late = perfectTolerance(1, 80);
        expect(late).toBeLessThan(early);
        expect(late).toBeGreaterThan(0.01);
    });
});
