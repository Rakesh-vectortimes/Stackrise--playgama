import { setMusicEnabled, setSfxEnabled } from './audio';

export interface SettingsState {
    sfx: boolean;
    music: boolean;
    /** When true, never call navigator.vibrate. */
    hapticsFree: boolean;
}

const KEY = 'stackrise-settings-v1';

const defaults: SettingsState = {
    sfx: true,
    music: true,
    hapticsFree: true,
};

let state: SettingsState = { ...defaults };

export function getSettings(): SettingsState {
    return state;
}

export function loadSettings(): SettingsState {
    try {
        const raw = localStorage.getItem(KEY);
        if (raw) {
            const parsed = JSON.parse(raw) as Partial<SettingsState>;
            state = { ...defaults, ...parsed };
        }
    } catch {
        state = { ...defaults };
    }
    applySettings();
    return state;
}

export function saveSettings(patch: Partial<SettingsState>): SettingsState {
    state = { ...state, ...patch };
    applySettings();
    try {
        localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
        /* ignore */
    }
    return state;
}

function applySettings(): void {
    setSfxEnabled(state.sfx);
    setMusicEnabled(state.music);
}

export function maybeVibrate(ms: number): void {
    if (state.hapticsFree) return;
    try {
        navigator.vibrate?.(ms);
    } catch {
        /* ignore */
    }
}
