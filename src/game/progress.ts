import { getSettings, loadSettings, saveSettings, type SettingsState } from './settings';

export interface ProgressData {
    bestEndless: number;
    shards: number;
    settings: SettingsState;
    unlockedSkins: string[];
    unlockedThemes: string[];
    equippedSkin: string;
    equippedTheme: string;
    levelStars: Record<string, number>;
    unlockedLevel: number;
    daily: { date: string; best: number; streak: number };
}

const STORAGE_KEY = 'stackrise-sky-v1';
const READ_TIMEOUT_MS = 3000;

const DEFAULT_SKINS = ['glass'];
const DEFAULT_THEMES = ['dawn'];

function empty(): ProgressData {
    return {
        bestEndless: 0,
        shards: 0,
        settings: { sfx: true, music: true, hapticsFree: true },
        unlockedSkins: [...DEFAULT_SKINS],
        unlockedThemes: [...DEFAULT_THEMES],
        equippedSkin: 'glass',
        equippedTheme: 'dawn',
        levelStars: {},
        unlockedLevel: 1,
        daily: { date: '', best: 0, streak: 0 },
    };
}

type Store = {
    get(key: string): string | null;
    set(key: string, value: string): void;
};

const memory = new Map<string, string>();

function browserStorage(): Storage | null {
    try {
        return window.localStorage;
    } catch {
        return null;
    }
}

const localStore: Store = {
    get(key) {
        try {
            const store = browserStorage();
            if (!store) return memory.get(key) ?? null;
            return store.getItem(key);
        } catch {
            return memory.get(key) ?? null;
        }
    },
    set(key, value) {
        memory.set(key, value);
        try {
            browserStorage()?.setItem(key, value);
        } catch {
            /* private mode / quota */
        }
    },
};

interface RemoteStore {
    get(): Promise<unknown>;
    set(value: unknown): Promise<void>;
}

let remote: RemoteStore | null = null;
let save: ProgressData = empty();

export function useRemoteStore(next: RemoteStore): void {
    remote = next;
}

function normalize(parsed: Partial<ProgressData>): ProgressData {
    const base = empty();
    return {
        bestEndless: Math.max(0, Number(parsed.bestEndless) || 0),
        shards: Math.max(0, Number(parsed.shards) || 0),
        settings: { ...base.settings, ...(parsed.settings ?? {}) },
        unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length
            ? parsed.unlockedSkins.map(String)
            : [...DEFAULT_SKINS],
        unlockedThemes: Array.isArray(parsed.unlockedThemes) && parsed.unlockedThemes.length
            ? parsed.unlockedThemes.map(String)
            : [...DEFAULT_THEMES],
        equippedSkin: String(parsed.equippedSkin || 'glass'),
        equippedTheme: String(parsed.equippedTheme || 'dawn'),
        levelStars: parsed.levelStars && typeof parsed.levelStars === 'object' ? parsed.levelStars : {},
        unlockedLevel: Math.max(1, Number(parsed.unlockedLevel) || 1),
        daily: {
            date: String(parsed.daily?.date || ''),
            best: Math.max(0, Number(parsed.daily?.best) || 0),
            streak: Math.max(0, Number(parsed.daily?.streak) || 0),
        },
    };
}

function fromRaw(raw: unknown): ProgressData {
    if (raw == null || raw === '') return empty();
    try {
        const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Partial<ProgressData>;
        if (!parsed || typeof parsed !== 'object') return empty();
        return normalize(parsed);
    } catch {
        return empty();
    }
}

function readLocal(): ProgressData {
    return fromRaw(localStore.get(STORAGE_KEY));
}

function write(): void {
    // Keep settings module in sync.
    save.settings = { ...getSettings() };
    const payload = JSON.stringify(save);
    if (remote) {
        try {
            void remote.set(save).catch(() => {
                localStore.set(STORAGE_KEY, payload);
            });
            localStore.set(STORAGE_KEY, payload);
            return;
        } catch {
            localStore.set(STORAGE_KEY, payload);
            return;
        }
    }
    localStore.set(STORAGE_KEY, payload);
}

/** Load save before first scene. Platform storage wins; 3 s timeout never hangs boot. */
export async function hydrateProgress(): Promise<void> {
    loadSettings();
    save = readLocal();

    // Migrate legacy best key.
    try {
        const legacy = Number(localStorage.getItem('stackrise-best') || '0') || 0;
        if (legacy > save.bestEndless) save.bestEndless = legacy;
    } catch {
        /* ignore */
    }

    if (remote) {
        try {
            const remoteRaw = await Promise.race([
                remote.get(),
                new Promise<null>((resolve) => window.setTimeout(() => resolve(null), READ_TIMEOUT_MS)),
            ]);
            if (remoteRaw != null && remoteRaw !== '') {
                const remoteSave = fromRaw(remoteRaw);
                // Prefer the richer of the two for best score / shards.
                save = normalize({
                    ...remoteSave,
                    bestEndless: Math.max(remoteSave.bestEndless, save.bestEndless),
                    shards: Math.max(remoteSave.shards, save.shards),
                });
            } else if (save.bestEndless > 0 || save.shards > 0) {
                // Seed platform from local once.
                write();
            }
        } catch {
            /* keep local */
        }
    }

    saveSettings(save.settings);
    // Mirror best into legacy key for older readers.
    try {
        localStorage.setItem('stackrise-best', String(save.bestEndless));
    } catch {
        /* ignore */
    }
}

export function getProgress(): ProgressData {
    return save;
}

export function setBestEndless(score: number): void {
    if (score > save.bestEndless) {
        save.bestEndless = score;
        try {
            localStorage.setItem('stackrise-best', String(score));
        } catch {
            /* ignore */
        }
        write();
    }
}

export function addShards(n: number): void {
    if (n <= 0) return;
    save.shards += Math.floor(n);
    write();
}

export function persistSettings(): void {
    save.settings = { ...getSettings() };
    write();
}

export function resetProgress(): void {
    const settings = { ...getSettings() };
    save = empty();
    save.settings = settings;
    try {
        localStorage.removeItem('stackrise-best');
    } catch {
        /* ignore */
    }
    write();
}

export function patchProgress(patch: Partial<ProgressData>): void {
    save = normalize({ ...save, ...patch });
    write();
}

export function setLevelStars(levelId: number, stars: number): void {
    const key = String(levelId);
    const prev = save.levelStars[key] ?? 0;
    if (stars > prev) save.levelStars[key] = stars;
    if (stars > 0 && levelId >= save.unlockedLevel) {
        save.unlockedLevel = Math.min(60, levelId + 1);
    }
    write();
}

export function recordDailyScore(date: string, score: number, streak: number): void {
    if (save.daily.date === date) {
        if (score > save.daily.best) save.daily.best = score;
        save.daily.streak = Math.max(save.daily.streak, streak);
    } else {
        save.daily = { date, best: score, streak };
    }
    write();
}

export function unlockItem(kind: 'skin' | 'theme', id: string, cost: number): boolean {
    const list = kind === 'skin' ? save.unlockedSkins : save.unlockedThemes;
    if (list.includes(id)) return true;
    if (save.shards < cost) return false;
    save.shards -= cost;
    list.push(id);
    write();
    return true;
}

export function equipItem(kind: 'skin' | 'theme', id: string): void {
    if (kind === 'skin') {
        if (!save.unlockedSkins.includes(id)) return;
        save.equippedSkin = id;
    } else {
        if (!save.unlockedThemes.includes(id)) return;
        save.equippedTheme = id;
    }
    write();
}

/** Test / e2e helper. */
export function __setProgressForTests(data: ProgressData): void {
    save = normalize(data);
}
