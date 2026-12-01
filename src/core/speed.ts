import { SLIDE_TRAVEL_MULT, SPEED_BASE, SPEED_CAP, SPEED_PER_HEIGHT } from './constants';

/** Slider speed in tower-units / second; rises with height, hard-capped. */
export function slideSpeed(height: number): number {
    const h = Math.max(0, height);
    return Math.min(SPEED_CAP, SPEED_BASE + h * SPEED_PER_HEIGHT);
}

/** Half-travel distance past centre so the slab remains readable. */
export function slideTravel(size: number): number {
    return Math.max(0.55, size * SLIDE_TRAVEL_MULT);
}
