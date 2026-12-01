/** Procedural WebAudio SFX — original, no sample files. */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let platformMuted = false;
let musicOn = true;
let sfxOn = true;

function ac(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.7;
        master.connect(ctx.destination);
    }
    return ctx;
}

function audible(): boolean {
    return !muted && !platformMuted && sfxOn;
}

export function setSfxEnabled(on: boolean): void {
    sfxOn = on;
}

export function setMusicEnabled(on: boolean): void {
    musicOn = on;
}

export function isSfxEnabled(): boolean {
    return sfxOn;
}

export function isMusicEnabled(): boolean {
    return musicOn;
}

export function setPlatformMuted(value: boolean): void {
    platformMuted = value;
    if (master && ctx) {
        master.gain.setTargetAtTime(value || muted ? 0 : 0.7, ctx.currentTime, 0.02);
    }
}

export function setMuted(value: boolean): void {
    muted = value;
    setPlatformMuted(platformMuted);
}

export function isPlatformMuted(): boolean {
    return platformMuted;
}

export async function resumeAudio(): Promise<void> {
    const c = ac();
    if (c && c.state === 'suspended') {
        try {
            await c.resume();
        } catch {
            /* ignore */
        }
    }
}

function tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    gain = 0.12,
    when = 0,
): void {
    if (!audible()) return;
    const c = ac();
    if (!c || !master) return;
    const t0 = c.currentTime + when;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
}

export function playDrop(): void {
    tone(180, 0.08, 'triangle', 0.1);
    tone(90, 0.12, 'sine', 0.06, 0.02);
}

export function playCut(): void {
    tone(320, 0.05, 'sawtooth', 0.04);
    tone(140, 0.1, 'triangle', 0.05, 0.03);
}

export function playPerfect(combo: number): void {
    const base = 520 + Math.min(12, combo) * 36;
    tone(base, 0.12, 'sine', 0.1);
    tone(base * 1.5, 0.16, 'triangle', 0.07, 0.04);
    tone(base * 2, 0.2, 'sine', 0.05, 0.08);
}

export function playMiss(): void {
    tone(110, 0.18, 'sawtooth', 0.08);
    tone(70, 0.22, 'triangle', 0.07, 0.05);
}

export function playUi(): void {
    tone(660, 0.05, 'sine', 0.05);
}

export function playMilestone(): void {
    tone(440, 0.1, 'triangle', 0.08);
    tone(554, 0.12, 'sine', 0.07, 0.06);
    tone(659, 0.16, 'triangle', 0.06, 0.12);
}

export function playNewBest(): void {
    tone(523, 0.1, 'sine', 0.08);
    tone(659, 0.12, 'triangle', 0.07, 0.08);
    tone(784, 0.18, 'sine', 0.06, 0.16);
}
