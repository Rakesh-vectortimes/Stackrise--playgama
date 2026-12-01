import { GROW_COMBO_THRESHOLD, GROW_FRACTION, ORIGINAL_SIZE } from './constants';
import type { Axis, BlockRect } from './types';

/**
 * After GROW_COMBO_THRESHOLD perfects in a row, nudge the active-axis size
 * back toward the original slab size (never beyond it).
 */
export function applyComboGrowth(
    block: BlockRect,
    axis: Axis,
    combo: number,
    originalSize: number = ORIGINAL_SIZE,
): { block: BlockRect; grew: boolean } {
    if (combo < GROW_COMBO_THRESHOLD) {
        return { block, grew: false };
    }

    if (axis === 'x') {
        if (block.sizeX >= originalSize - 1e-9) return { block, grew: false };
        const next = Math.min(originalSize, block.sizeX + (originalSize - block.sizeX) * GROW_FRACTION + 0.02);
        return { block: { ...block, sizeX: next }, grew: next > block.sizeX + 1e-9 };
    }

    if (block.sizeZ >= originalSize - 1e-9) return { block, grew: false };
    const next = Math.min(originalSize, block.sizeZ + (originalSize - block.sizeZ) * GROW_FRACTION + 0.02);
    return { block: { ...block, sizeZ: next }, grew: next > block.sizeZ + 1e-9 };
}
