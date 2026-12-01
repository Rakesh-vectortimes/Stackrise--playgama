import { setPlatformMuted } from './audio';

type Reason = 'visibility' | 'platform' | 'interstitial' | 'rewarded' | 'platform-audio';

const reasons = new Set<Reason>();
let game: Phaser.Game | null = null;
let platformAudioOff = false;

export function bindPauseGame(g: Phaser.Game): void {
    game = g;
    apply();
}

export function setPauseReason(reason: Reason, active: boolean): void {
    if (active) reasons.add(reason);
    else reasons.delete(reason);
    apply();
}

export function setPlatformAudioEnabled(enabled: boolean): void {
    platformAudioOff = !enabled;
    apply();
}

export function isAdOpen(): boolean {
    return reasons.has('interstitial') || reasons.has('rewarded');
}

export function isHostPaused(): boolean {
    return reasons.has('visibility')
        || reasons.has('platform')
        || reasons.has('interstitial')
        || reasons.has('rewarded');
}

/** Drop ad pause locks when starting a fresh run (host may never send closed). */
export function clearAdPauseReasons(): void {
    reasons.delete('interstitial');
    reasons.delete('rewarded');
    apply();
}

function apply(): void {
    const paused = isHostPaused();
    const forceMute = isAdOpen() || reasons.has('visibility') || platformAudioOff;
    setPlatformMuted(forceMute);

    if (!game) return;
    if (paused) game.loop.sleep();
    else game.loop.wake();
}
