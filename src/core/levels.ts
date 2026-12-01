/** Sky Level schema + star / goal helpers (pure, unit-tested). */

export type GoalType = 'height' | 'perfects' | 'score' | 'combo';

export interface LevelGoal {
    type: GoalType;
    target: number;
}

export interface LevelModifiers {
    /** Starting slab size (both axes), default 1. */
    startSize?: number;
    /** Constant slider drift (tower units / sec). */
    wind?: number;
    /** Oscillate the base centre on the inactive axis. */
    movingBase?: boolean;
    /** Soft time limit in seconds (fail if goal unmet). */
    timeLimit?: number;
    /** From this height, multiply slider speed. */
    speedBurstAt?: number;
    /** Speed multiplier when burst is active (default 2). */
    speedMult?: number;
}

export interface SkyLevel {
    id: number;
    name: string;
    goal: LevelGoal;
    /** Thresholds for 1 / 2 / 3 stars (same metric as goal.type, except height uses perfects for 2–3). */
    stars: [number, number, number];
    modifiers?: LevelModifiers;
}

export interface LevelProgressSnapshot {
    height: number;
    perfects: number;
    score: number;
    combo: number;
    alive: boolean;
}

export function validateLevel(level: SkyLevel): string[] {
    const errors: string[] = [];
    if (!Number.isInteger(level.id) || level.id < 1) errors.push('id');
    if (!level.name) errors.push('name');
    if (!level.goal || !['height', 'perfects', 'score', 'combo'].includes(level.goal.type)) {
        errors.push('goal.type');
    }
    if (!level.goal || !(level.goal.target > 0)) errors.push('goal.target');
    if (!Array.isArray(level.stars) || level.stars.length !== 3) errors.push('stars');
    else if (level.stars[0]! > level.stars[1]! || level.stars[1]! > level.stars[2]!) {
        errors.push('stars order');
    }
    const m = level.modifiers;
    if (m?.startSize != null && (m.startSize <= 0.15 || m.startSize > 1)) errors.push('startSize');
    if (m?.wind != null && m.wind < 0) errors.push('wind');
    if (m?.timeLimit != null && m.timeLimit < 5) errors.push('timeLimit');
    return errors;
}

export function goalMet(level: SkyLevel, snap: LevelProgressSnapshot): boolean {
    switch (level.goal.type) {
        case 'height':
            return snap.height >= level.goal.target;
        case 'perfects':
            return snap.perfects >= level.goal.target;
        case 'score':
            return snap.score >= level.goal.target;
        case 'combo':
            return snap.combo >= level.goal.target;
    }
}

/** Stars earned when the goal is met (0 if unmet). */
export function evaluateStars(level: SkyLevel, snap: LevelProgressSnapshot): 0 | 1 | 2 | 3 {
    if (!goalMet(level, snap)) return 0;
    const metric = starMetric(level, snap);
    if (metric >= level.stars[2]!) return 3;
    if (metric >= level.stars[1]!) return 2;
    if (metric >= level.stars[0]!) return 1;
    return 1; // goal met always grants at least 1
}

function starMetric(level: SkyLevel, snap: LevelProgressSnapshot): number {
    // For height goals, stars scale with perfects; otherwise use the goal metric.
    if (level.goal.type === 'height') return snap.perfects;
    if (level.goal.type === 'perfects') return snap.perfects;
    if (level.goal.type === 'score') return snap.score;
    return snap.combo;
}

/**
 * Perfect-drop bot: always places at centre. Returns true if the goal is reachable
 * under perfect play (ignores wind / moving base / time — those are human spice).
 */
export function isAchievableWithPerfectBot(level: SkyLevel): boolean {
    const start = level.modifiers?.startSize ?? 1;
    if (start <= 0.15) return false;
    switch (level.goal.type) {
        case 'height':
            return level.goal.target <= 80;
        case 'perfects':
            return level.goal.target <= 60;
        case 'score':
            return level.goal.target <= 200;
        case 'combo':
            return level.goal.target <= 30;
    }
}
