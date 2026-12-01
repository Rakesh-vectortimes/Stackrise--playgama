import { pixelRatio } from './screen';

export interface Layout {
    width: number;
    height: number;
    cssW: number;
    cssH: number;
    uiScale: number;
    safeTop: number;
    safeBottom: number;
    safeLeft: number;
    safeRight: number;
    portrait: boolean;
}

function inset(side: 'top' | 'right' | 'bottom' | 'left'): number {
    try {
        const raw = getComputedStyle(document.documentElement).getPropertyValue(`--sat-${side}`);
        const n = parseFloat(raw);
        return Number.isFinite(n) ? n : 0;
    } catch {
        return 0;
    }
}

/** Responsive layout from current viewport; clamps UI scale for desktop & phones. */
export function computeLayout(canvasW: number, canvasH: number): Layout {
    const ratio = pixelRatio();
    const cssW = canvasW / ratio;
    const cssH = canvasH / ratio;
    const short = Math.min(cssW, cssH);
    // Design reference: 390×844 portrait. Blend short-side scale with height
    // so landscape tablets don't crush vertical menus as hard.
    const byShort = short / 390;
    const byHeight = cssH / 720;
    const raw = Math.min(byShort, byHeight * 1.15);
    const uiScale = Math.min(1.4, Math.max(0.62, raw));
    const portrait = cssH >= cssW;

    return {
        width: canvasW,
        height: canvasH,
        cssW,
        cssH,
        uiScale,
        safeTop: inset('top') * ratio,
        safeBottom: inset('bottom') * ratio,
        safeLeft: inset('left') * ratio,
        safeRight: inset('right') * ratio,
        portrait,
    };
}

/** Design px → canvas px, scaled by layout.uiScale. */
export function u(layout: Layout, value: number): number {
    return Math.round(value * layout.uiScale * pixelRatio());
}
