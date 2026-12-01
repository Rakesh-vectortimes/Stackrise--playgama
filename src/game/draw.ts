import type { Graphics } from 'phaser';

export interface GradientStop {
    t: number;
    c: number;
}

function mix(a: number, b: number, t: number): number {
    const ar = (a >> 16) & 0xff;
    const ag = (a >> 8) & 0xff;
    const ab = a & 0xff;
    const br = (b >> 16) & 0xff;
    const bg = (b >> 8) & 0xff;
    const bb = b & 0xff;
    return (
        (Math.round(ar + (br - ar) * t) << 16) |
        (Math.round(ag + (bg - ag) * t) << 8) |
        Math.round(ab + (bb - ab) * t)
    );
}

function sampleStops(t: number, stops: GradientStop[]): number {
    if (stops.length === 0) return 0;
    if (stops.length === 1) return stops[0]!.c;
    const tt = Math.min(1, Math.max(0, t));
    let i = 0;
    while (i + 1 < stops.length && tt > stops[i + 1]!.t) i += 1;
    const a = stops[i]!;
    const b = stops[Math.min(stops.length - 1, i + 1)]!;
    const span = Math.max(1e-6, b.t - a.t);
    return mix(a.c, b.c, (tt - a.t) / span);
}

/**
 * Smooth vertical gradient without fillGradientStyle (unsafe on some Canvas backends).
 * Uses many thin bands so there are no hard stripes.
 */
export function fillVerticalGradient(
    g: Graphics,
    width: number,
    height: number,
    stops: GradientStop[],
    bands = 160,
): void {
    const h = Math.max(1, height);
    const bandH = h / bands;
    for (let i = 0; i < bands; i++) {
        const t = (i + 0.5) / bands;
        g.fillStyle(sampleStops(t, stops), 1);
        const y0 = Math.floor(i * bandH);
        const y1 = Math.floor((i + 1) * bandH);
        g.fillRect(0, y0, width, Math.max(1, y1 - y0 + 1));
    }
}

/** Legacy 2-colour helper — now routes through the smooth banded gradient. */
export function fillVerticalWash(
    g: Graphics,
    width: number,
    height: number,
    top: number,
    bottom: number,
): void {
    fillVerticalGradient(g, width, height, [
        { t: 0, c: top },
        { t: 0.55, c: mix(top, bottom, 0.45) },
        { t: 1, c: bottom },
    ]);
}

export function darkenColour(c: number, amount: number): number {
    return mix(c, 0x000000, amount);
}
