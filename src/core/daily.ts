/** Seeded Daily Tower generator — same UTC date ⇒ same challenge. */

export interface DailyChallenge {
    date: string;
    seed: number;
    startSize: number;
    wind: number;
    speedMult: number;
    label: string;
}

/** Mulberry32 PRNG. */
export function mulberry32(seed: number): () => number {
    let t = seed >>> 0;
    return () => {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

export function dateKey(date: Date = new Date()): string {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function seedFromDateKey(key: string): number {
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) {
        h ^= key.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

export function generateDaily(date: Date = new Date()): DailyChallenge {
    const key = dateKey(date);
    const seed = seedFromDateKey(key);
    const rnd = mulberry32(seed);
    const startSize = Math.round((0.55 + rnd() * 0.4) * 100) / 100;
    const wind = Math.round(rnd() * 0.35 * 100) / 100;
    const speedMult = Math.round((1.05 + rnd() * 0.55) * 100) / 100;
    const labels = ['Dawn Spire', 'Cloud Needle', 'Aurora Mast', 'Orbit Pillar', 'Nebula Stem'];
    const label = labels[Math.floor(rnd() * labels.length)]!;
    return { date: key, seed, startSize, wind, speedMult, label };
}

/** Streak: +1 if yesterday was played and today is new; reset if gap. */
export function nextStreak(
    prev: { date: string; streak: number },
    today: string,
    scoredToday: boolean,
): { date: string; streak: number } {
    if (!scoredToday) return prev;
    if (prev.date === today) return prev;
    const prevDay = previousDateKey(today);
    if (prev.date === prevDay) return { date: today, streak: prev.streak + 1 };
    return { date: today, streak: 1 };
}

export function previousDateKey(key: string): string {
    const [y, m, d] = key.split('-').map(Number);
    const dt = new Date(Date.UTC(y!, m! - 1, d!));
    dt.setUTCDate(dt.getUTCDate() - 1);
    return dateKey(dt);
}
