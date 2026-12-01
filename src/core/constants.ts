/** Starting slab size in tower units (both axes). */
export const BASE_SIZE = 1;

/** Block thickness in tower Y units (visual height). */
export const BLOCK_HEIGHT = 0.38;

/** Perfect snap tolerance as a fraction of the active-axis size at height 0. */
export const PERFECT_TOLERANCE_FRACTION = 0.03;

/** Minimum tolerance fraction (shrinks with height). */
export const PERFECT_TOLERANCE_MIN = 0.012;

/** Heights over which tolerance lerps from start → min. */
export const PERFECT_TOLERANCE_HEIGHT = 40;

/** Perfects in a row before the slab starts growing back. */
export const GROW_COMBO_THRESHOLD = 5;

/** Fraction of missing size restored per grow tick (capped at original). */
export const GROW_FRACTION = 0.08;

/** Slider speeds (tower units / second). */
export const SPEED_BASE = 1.35;
export const SPEED_PER_HEIGHT = 0.028;
export const SPEED_CAP = 3.2;

/** How far past the tower the slider travels (as a multiple of current size). */
export const SLIDE_TRAVEL_MULT = 1.65;

/** Score: +1 per placed block, plus combo bonus. */
export const SCORE_PER_BLOCK = 1;
export const SCORE_PERFECT_BONUS = 1;
export const SCORE_COMBO_STEP = 1;
export const SCORE_COMBO_BONUS_START = 3;

/** Original size remembered for grow-cap. */
export const ORIGINAL_SIZE = BASE_SIZE;
