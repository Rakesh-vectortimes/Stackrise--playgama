import { describe, expect, it } from 'vitest';
import { BLOCK_HEIGHT } from '../../src/core/constants';
import {
    defaultMetrics,
    layerBottomY,
    layerTopScreenY,
    layerTopY,
    movingLayerIndex,
    project,
} from '../../src/core/iso';
import { TowerGame } from '../../src/core/tower';

describe('moving block height', () => {
    it('places the slider exactly one block-height above the top slab', () => {
        const tower = new TowerGame();
        expect(tower.state.height).toBe(0);
        expect(tower.movingLayer()).toBe(1);
        expect(movingLayerIndex(tower.state.height)).toBe(tower.state.blocks.length);

        const m = defaultMetrics(390, 844);
        const topLayer = tower.state.height; // base = 0
        const moveLayer = tower.movingLayer();

        // Tower-space: slider bottom == current top face.
        expect(layerBottomY(moveLayer)).toBe(layerTopY(topLayer));
        expect(layerBottomY(moveLayer) - layerTopY(topLayer)).toBe(0);
        expect(layerTopY(moveLayer) - layerTopY(topLayer)).toBe(BLOCK_HEIGHT);

        // Screen-space: slider top is above (smaller y) the top slab's top.
        const topFaceY = layerTopScreenY(topLayer, m);
        const moveBottomY = project(0, 0, layerBottomY(moveLayer), m).y;
        const moveTopY = layerTopScreenY(moveLayer, m);
        expect(moveBottomY).toBeCloseTo(topFaceY, 5);
        expect(moveTopY).toBeLessThan(topFaceY);
    });

    it('keeps the gap after several perfect places', () => {
        const tower = new TowerGame();
        for (let i = 0; i < 5; i++) {
            tower.state.sliderPos = 0;
            const ev = tower.drop();
            expect(ev.outcome.kind).toBe('placed');
        }
        expect(tower.movingLayer()).toBe(tower.state.height + 1);
        expect(layerBottomY(tower.movingLayer())).toBe(layerTopY(tower.state.height));
    });
});
