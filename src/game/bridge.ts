import { setPauseReason, setPlatformAudioEnabled } from './pause';
import { useRemoteStore } from './progress';

const INIT_TIMEOUT_MS = 3000;
const SAVE_KEY = 'stackrise-sky-v1';

interface PlaygamaBridge {
    initialize: () => Promise<void> | void;
    isInitialized?: boolean;
    EVENT_NAME?: {
        PAUSE_STATE_CHANGED?: string;
        AUDIO_STATE_CHANGED?: string;
        INTERSTITIAL_STATE_CHANGED?: string;
        REWARDED_STATE_CHANGED?: string;
    };
    platform?: {
        id?: string;
        sendMessage: (name: string, data?: object) => Promise<unknown> | void;
        isAudioEnabled?: boolean;
        isPaused?: boolean;
        language?: string;
        on: (event: string, cb: (value: boolean | string) => void) => void;
    };
    storage?: {
        get: (keys: string[]) => Promise<unknown[] | null>;
        set: (keys: string[], values: unknown[]) => Promise<void>;
    };
    advertisement?: {
        isInterstitialSupported?: boolean;
        isRewardedSupported?: boolean;
        showInterstitial?: (placement?: string | null) => Promise<unknown> | void;
        showRewarded?: (placement?: string | null) => Promise<unknown> | void;
        /** Legacy alias used by some older SDK builds. */
        showRewardedVideo?: (placement?: string | null) => Promise<unknown> | void;
        on?: (event: string, cb: (value: string) => void) => void;
    };
}

declare global {
    interface Window {
        bridge?: PlaygamaBridge;
        __gameReadySent?: boolean;
        __bridgeReady?: Promise<unknown>;
    }
}

let ready = false;
export let platformLanguage = 'en';

type RewardedHandler = (state: string) => void;
let rewardedHandler: RewardedHandler | null = null;

function settle<T>(value: T | Promise<T> | void): void {
    if (value && typeof (value as Promise<T>).then === 'function') {
        void (value as Promise<T>).catch(() => {
            /* Host rejections must not break gameplay. */
        });
    }
}

function wireAdEvents(
    target: { on: (event: string, cb: (value: boolean | string) => void) => void },
    bridge: PlaygamaBridge,
): void {
    const interstitialEvent = bridge.EVENT_NAME?.INTERSTITIAL_STATE_CHANGED ?? 'interstitial_state_changed';
    const rewardedEvent = bridge.EVENT_NAME?.REWARDED_STATE_CHANGED ?? 'rewarded_state_changed';

    target.on(interstitialEvent, (state) => {
        const s = String(state);
        // Pause + mute while the interstitial loads/opens (platform events also cover this).
        if (s === 'opened' || s === 'loading') setPauseReason('interstitial', true);
        if (s === 'closed' || s === 'failed') setPauseReason('interstitial', false);
    });

    target.on(rewardedEvent, (state) => {
        const s = String(state);
        if (s === 'opened' || s === 'loading' || s === 'rewarded') setPauseReason('rewarded', true);
        if (s === 'closed' || s === 'failed') setPauseReason('rewarded', false);
        rewardedHandler?.(s);
    });
}

function wire(bridge: PlaygamaBridge): void {
    const platform = bridge.platform;
    if (platform) {
        platformLanguage = platform.language || 'en';
        if (platform.isAudioEnabled === false) setPlatformAudioEnabled(false);
        if (platform.isPaused) setPauseReason('platform', true);

        const pauseEvent = bridge.EVENT_NAME?.PAUSE_STATE_CHANGED ?? 'pause_state_changed';
        const audioEvent = bridge.EVENT_NAME?.AUDIO_STATE_CHANGED ?? 'audio_state_changed';
        platform.on(pauseEvent, (isPaused) => setPauseReason('platform', Boolean(isPaused)));
        platform.on(audioEvent, (isEnabled) => setPlatformAudioEnabled(Boolean(isEnabled)));

        wireAdEvents(platform, bridge);
    }

    if (bridge.advertisement?.on) {
        wireAdEvents(bridge.advertisement, bridge);
    }

    if (bridge.storage) {
        const storage = bridge.storage;
        useRemoteStore({
            async get() {
                const data = await storage.get([SAVE_KEY]);
                return data?.[0] ?? null;
            },
            async set(value) {
                await storage.set([SAVE_KEY], [typeof value === 'string' ? value : JSON.stringify(value)]);
            },
        });
    }
}

export function onRewardedState(handler: RewardedHandler | null): void {
    rewardedHandler = handler;
}

/** Confirm game_ready once the first scene is up (idempotent). */
export function announceReady(): void {
    document.getElementById('boot')?.remove();
    if (window.__gameReadySent) return;
    try {
        window.bridge!.platform!.sendMessage('game_ready');
        console.log('[bridge] game_ready sent', window.bridge!.platform!.id);
        window.__gameReadySent = true;
    } catch (err) {
        console.warn('[bridge] game_ready failed', err);
    }
}

/** Await the inline Bridge init (never call initialize() twice). */
export async function initPlatform(): Promise<void> {
    const bridge = window.bridge;
    if (!bridge) {
        console.error('[bridge] SDK missing');
        return;
    }

    const pending = window.__bridgeReady
        ? Promise.resolve(window.__bridgeReady)
        : Promise.resolve();

    const initDone = pending.then(() => {
        ready = true;
        announceReady();
        wire(bridge);
    });

    await Promise.race([
        initDone,
        new Promise<void>((resolve) => window.setTimeout(resolve, INIT_TIMEOUT_MS)),
    ]);

    if (!ready) {
        ready = true;
        announceReady();
        wire(bridge);
    }
}

export function isBridgeReady(): boolean {
    return ready;
}

export function sendMessage(name: string, data?: Record<string, string>): void {
    const platform = window.bridge?.platform;
    if (!ready || !platform) return;
    try {
        settle(platform.sendMessage(name, data));
    } catch {
        /* Host may reject unknown messages. */
    }
}

/** Hide rewarded CTAs when the host cannot serve rewarded ads. */
export function isRewardedSupported(): boolean {
    const ad = window.bridge?.advertisement;
    if (!ad) return false;
    // Prefer the official flag; if missing, fall back to presence of a show method.
    if (typeof ad.isRewardedSupported === 'boolean') return ad.isRewardedSupported;
    return typeof ad.showRewarded === 'function' || typeof ad.showRewardedVideo === 'function';
}

export function isInterstitialSupported(): boolean {
    const ad = window.bridge?.advertisement;
    if (!ad) return false;
    if (typeof ad.isInterstitialSupported === 'boolean') return ad.isInterstitialSupported;
    return typeof ad.showInterstitial === 'function';
}

export function showInterstitial(placement: string): void {
    const show = window.bridge?.advertisement?.showInterstitial;
    if (!ready || !show) return;
    try {
        settle(show(placement));
    } catch {
        /* Ads are optional. */
    }
}

export function showRewarded(placement: string): void {
    const ad = window.bridge?.advertisement;
    const show = ad?.showRewarded ?? ad?.showRewardedVideo;
    if (!ready || !show) return;
    try {
        settle(show(placement));
    } catch {
        /* Ads are optional. */
    }
}
