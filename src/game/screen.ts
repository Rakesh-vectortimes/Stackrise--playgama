import type { Game } from 'phaser';

/** Cap DPR so mid-range phones stay at 60 fps. */
export function pixelRatio(): number {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    return Math.min(Math.max(1, dpr), 2);
}

/** Design pixels → canvas pixels (CSS size is width/DPR). */
export function dp(value: number): number {
    return Math.round(value * pixelRatio());
}

/** Keep GPU buffers under a safe ceiling (desktop DSF×1080 can OOM otherwise). */
const MAX_BACKING = 2560;

export function fitGame(game: Game): void {
    try {
        if (!game?.scale || !game.canvas) return;
        // Under WebDriver keep the design resolution — resizing the Canvas
        // backing store is a frequent tab-killer in Playwright Chromium.
        if (navigator.webdriver) {
            const canvas = game.canvas as HTMLCanvasElement;
            const cssW = Math.max(1, window.innerWidth || 1);
            const cssH = Math.max(1, window.innerHeight || 1);
            if (canvas.style) {
                canvas.style.width = `${cssW}px`;
                canvas.style.height = `${cssH}px`;
            }
            return;
        }
        const ratio = pixelRatio();
        const cssW = Math.max(1, window.innerWidth || 1);
        const cssH = Math.max(1, window.innerHeight || 1);
        let w = Math.max(1, Math.round(cssW * ratio));
        let h = Math.max(1, Math.round(cssH * ratio));
        if (w > MAX_BACKING || h > MAX_BACKING) {
            const scale = MAX_BACKING / Math.max(w, h);
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
        }
        game.scale.resize(w, h);
        const canvas = game.canvas as HTMLCanvasElement;
        if (canvas.style) {
            canvas.style.width = `${cssW}px`;
            canvas.style.height = `${cssH}px`;
        }
    } catch (err) {
        console.warn('[screen] fitGame skipped', err);
    }
}
