import { describe, expect, it } from 'vitest';
import { GROW_COMBO_THRESHOLD, ORIGINAL_SIZE, SPEED_BASE, SPEED_CAP } from '../../src/core/constants';
import { applyComboGrowth } from '../../src/core/growth';
import { scoreForDrop } from '../../src/core/scoring';
import { slideSpeed } from '../../src/core/speed';
import { TowerGame } from '../../src/core/tower';

describe('speed curve', () => {
    it('starts at base and never exceeds cap', () => {
        expect(slideSpeed(0)).toBeCloseTo(SPEED_BASE);
        expect(slideSpeed(10)).toBeGreaterThan(SPEED_BASE);
        expect(slideSpeed(10_000)).toBe(SPEED_CAP);
    });
});

describe('scoring', () => {
    it('awards block + perfect + combo bonuses', () => {
        expect(scoreForDrop(false, 0)).toBe(1);
        expect(scoreForDrop(true, 1)).toBe(2);
        expect(scoreForDrop(true, 3)).toBeGreaterThan(2);
    });
});

describe('combo growth', () => {
    it('does not grow before threshold', () => {
        const block = { x: 0, z: 0, sizeX: 0.5, sizeZ: 0.5 };
        const { grew } = applyComboGrowth(block, 'x', GROW_COMBO_THRESHOLD - 1);
        expect(grew).toBe(false);
    });

    it('grows toward original and never past it', () => {
        let block = { x: 0, z: 0, sizeX: 0.4, sizeZ: 0.4 };
        for (let i = 0; i < 40; i++) {
            const r = applyComboGrowth(block, 'x', GROW_COMBO_THRESHOLD + i);
            block = r.block;
        }
        expect(block.sizeX).toBeLessThanOrEqual(ORIGINAL_SIZE + 1e-9);
        expect(block.sizeX).toBeGreaterThan(0.4);
    });
});

describe('TowerGame', () => {
    it('places on perfect centre drop and alternates axes', () => {
        const game = new TowerGame();
        game.state.sliderPos = 0;
        const a = game.drop();
        expect(a.outcome.kind).toBe('placed');
        expect(a.outcome.slice.perfect).toBe(true);
        expect(game.state.height).toBe(1);
        expect(game.state.axis).toBe('z');

        game.state.sliderPos = 0;
        const b = game.drop();
        expect(b.outcome.kind).toBe('placed');
        expect(game.state.axis).toBe('x');
    });

    it('cuts overhang and shrinks the next slab', () => {
        const game = new TowerGame();
        game.state.sliderPos = 0.3;
        const event = game.drop();
        expect(event.outcome.kind).toBe('placed');
        expect(event.cut).not.toBeNull();
        expect(game.top().sizeX).toBeLessThan(1);
    });

    it('ends the run on a total miss', () => {
        const game = new TowerGame();
        game.state.sliderPos = 5;
        const event = game.drop();
        expect(event.outcome.kind).toBe('miss');
        expect(game.state.alive).toBe(false);
    });

    it('continueAfterMiss restores play', () => {
        const game = new TowerGame();
        game.state.sliderPos = 5;
        game.drop();
        expect(game.state.alive).toBe(false);
        game.continueAfterMiss();
        expect(game.state.alive).toBe(true);
        game.state.sliderPos = 0;
        expect(game.drop().outcome.kind).toBe('placed');
    });

    it('perfect bot can stack many blocks', () => {
        const game = new TowerGame();
        for (let i = 0; i < 30; i++) {
            game.state.sliderPos = 0;
            const event = game.drop();
            expect(event.outcome.kind).toBe('placed');
        }
        expect(game.state.score).toBeGreaterThanOrEqual(30);
        expect(game.state.height).toBe(30);
    });
});
