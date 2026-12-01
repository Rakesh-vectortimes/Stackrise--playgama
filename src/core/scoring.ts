import {
    SCORE_COMBO_BONUS_START,
    SCORE_COMBO_STEP,
    SCORE_PERFECT_BONUS,
    SCORE_PER_BLOCK,
} from './constants';

/** Points awarded for a successful drop. */
export function scoreForDrop(perfect: boolean, comboAfter: number): number {
    let score = SCORE_PER_BLOCK;
    if (perfect) {
        score += SCORE_PERFECT_BONUS;
        if (comboAfter >= SCORE_COMBO_BONUS_START) {
            score += (comboAfter - SCORE_COMBO_BONUS_START + 1) * SCORE_COMBO_STEP;
        }
    }
    return score;
}

/** Coins earned from a finished run (height + perfects). */
export function shardsForRun(height: number, perfects: number): number {
    // Slightly generous so shop tiers (50 → 500) feel reachable.
    return Math.max(0, Math.floor(height * 1.25) + Math.floor(perfects * 0.75) + 3);
}
