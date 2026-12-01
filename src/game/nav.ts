import type { Scene } from 'phaser';

let busy = false;

export function isNavigating(): boolean {
    return busy;
}

/**
 * Switch scenes safely. No camera fades (those were leaving a stuck black screen
 * when fade-out completed but fade-in never ran).
 */
export function goTo(from: Scene, key: string, data?: object): void {
    if (busy) return;
    busy = true;
    try {
        from.cameras.main.resetFX();
        from.scene.start(key, data);
    } catch (err) {
        console.warn('[nav] goTo failed', key, err);
        busy = false;
        return;
    }
    window.setTimeout(() => {
        busy = false;
    }, 200);
}

export function fadeIn(scene: Scene): void {
    try {
        scene.cameras.main.resetFX();
        scene.cameras.main.setAlpha(1);
    } catch {
        /* ignore */
    }
}
