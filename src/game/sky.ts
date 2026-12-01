import type { Graphics } from 'phaser';
import { themePalette, type ThemePalette } from '../core/collection';
import { darkenColour, fillVerticalGradient, type GradientStop } from './draw';
import { shade } from './palette';

export type SkyStage = 'island' | 'sunset' | 'dusk' | 'night' | 'space';

export interface SkyPalette {
    stage: SkyStage;
    top: number;
    bottom: number;
    cloud: number;
    star: number;
    ambience: number;
}

const HEIGHT_STAGES: { at: number; stage: SkyStage; star: number }[] = [
    { at: 0, stage: 'island', star: 0 },
    { at: 12, stage: 'sunset', star: 0.08 },
    { at: 28, stage: 'dusk', star: 0.35 },
    { at: 45, stage: 'night', star: 0.75 },
    { at: 70, stage: 'space', star: 1 },
];

function hash01(n: number): number {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
}

function themeStops(theme: ThemePalette, themeId: string, ambience: number): GradientStop[] {
    if (themeId === 'sunset') {
        return [
            { t: 0, c: theme.top },
            { t: 0.18, c: mix(theme.top, 0x8a2a6a, 0.5) },
            { t: 0.36, c: 0x8a2a6a },
            { t: 0.52, c: mix(0x8a2a6a, 0xff7a3a, 0.45) },
            { t: 0.68, c: 0xff7a3a },
            { t: 0.85, c: mix(0xff7a3a, 0xffb070, 0.55) },
            { t: 1, c: mix(0xffb070, 0xc090b8, 0.35) },
        ];
    }
    if (themeId === 'night') {
        return [
            { t: 0, c: 0x040814 },
            { t: 0.45, c: theme.top },
            { t: 1, c: theme.bottom },
        ];
    }
    if (themeId === 'nebula') {
        return [
            { t: 0, c: 0x0c0218 },
            { t: 0.4, c: theme.top },
            { t: 0.7, c: 0x5a2a9a },
            { t: 1, c: theme.bottom },
        ];
    }
    if (themeId === 'void') {
        return [
            { t: 0, c: 0x000000 },
            { t: 0.55, c: 0x050810 },
            { t: 1, c: theme.bottom },
        ];
    }
    // Dawn — soft blue → peach horizon (no hard ground band).
    const peach = shade(theme.bottom, 1.05);
    return [
        { t: 0, c: theme.top },
        { t: 0.22, c: mix(theme.top, 0x4a6a8a, 0.45) },
        { t: 0.42, c: 0x5a7a9a },
        { t: 0.58, c: mix(0x5a7a9a, peach, 0.35) },
        { t: 0.7, c: mix(0x5a7a9a, peach, 0.55) },
        { t: 0.86, c: mix(peach, 0x9aacd0, 0.25) },
        { t: 1, c: mix(peach, 0xb0c4e0, 0.4) },
    ].map((s) => ({
        t: s.t,
        c: ambience > 0.01 ? mix(s.c, 0x0c1024, ambience * 0.35) : s.c,
    }));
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

export function skyAt(height: number): SkyPalette {
    const h = Math.max(0, height);
    let i = 0;
    while (i + 1 < HEIGHT_STAGES.length && h >= HEIGHT_STAGES[i + 1]!.at) i += 1;
    const a = HEIGHT_STAGES[i]!;
    const b = HEIGHT_STAGES[Math.min(HEIGHT_STAGES.length - 1, i + 1)]!;
    const span = Math.max(1, b.at - a.at);
    const t = i === HEIGHT_STAGES.length - 1 ? 0 : Math.min(1, Math.max(0, (h - a.at) / span));
    const theme = themePalette('dawn');
    return {
        stage: t < 0.5 ? a.stage : b.stage,
        top: theme.top,
        bottom: theme.bottom,
        cloud: theme.cloud,
        star: a.star + (b.star - a.star) * t,
        ambience: Math.min(1, h / 70),
    };
}

export function drawSkyBackdrop(
    g: Graphics,
    width: number,
    height: number,
    towerHeight: number,
    timeSec: number,
    themeId = 'dawn',
    dim = 0,
): SkyPalette {
    const theme = themePalette(themeId);
    const base = skyAt(towerHeight);
    const ambience = base.ambience;
    const star = Math.max(base.star, theme.starBoost * (0.55 + ambience * 0.45));

    fillVerticalGradient(g, width, height, themeStops(theme, themeId, ambience));
    if (dim > 0) {
        g.fillStyle(0x000000, dim);
        g.fillRect(0, 0, width, height);
    }

    drawThemeScenery(g, 0, 0, width, height, themeId, theme, timeSec, ambience, star);

    return {
        stage: base.stage,
        top: theme.top,
        bottom: theme.bottom,
        cloud: theme.cloud,
        star,
        ambience,
    };
}

function drawThemeScenery(
    g: Graphics,
    ox: number,
    oy: number,
    width: number,
    height: number,
    themeId: string,
    theme: ThemePalette,
    timeSec: number,
    ambience: number,
    star: number,
    alphaMul = 1,
): void {
    const cloudFade = Math.max(0, 1 - ambience * 1.1) * alphaMul;

    if (themeId === 'dawn' || themeId === 'sunset') {
        drawParallaxClouds(g, ox, oy, width, height, timeSec, theme.cloud, cloudFade * (themeId === 'sunset' ? 0.7 : 1));
    }
    if (themeId === 'sunset') {
        const sx = ox + width * 0.72;
        const sy = oy + height * 0.58;
        g.fillStyle(0xffe0a0, 0.35 * cloudFade);
        g.fillCircle(sx, sy, Math.min(width, height) * 0.18);
        g.fillStyle(0xff9040, 0.55 * cloudFade);
        g.fillCircle(sx, sy, Math.min(width, height) * 0.1);
        for (let i = 0; i < 5; i++) {
            const ang = -0.9 + i * 0.28;
            g.lineStyle(Math.max(2, width * 0.008), 0xffc080, 0.12 * cloudFade);
            g.lineBetween(sx, sy, sx + Math.cos(ang) * width * 0.55, sy + Math.sin(ang) * height * 0.45);
        }
    }
    if (themeId === 'night' || themeId === 'nebula' || themeId === 'void' || star > 0.05) {
        drawStars(g, ox, oy, width, height, timeSec, star * alphaMul, themeId);
    }
    if (themeId === 'night') {
        const mx = ox + width * 0.78;
        const my = oy + height * 0.18;
        const r = Math.min(width, height) * 0.05;
        g.fillStyle(0xe8f0ff, 0.9 * alphaMul);
        g.fillCircle(mx, my, r);
        g.fillStyle(darkenColour(theme.top, 0.2), 1 * alphaMul);
        g.fillCircle(mx + r * 0.35, my - r * 0.1, r * 0.85);
        g.lineStyle(Math.max(3, height * 0.012), 0x4affc0, 0.22 * alphaMul);
        for (let i = 0; i < 3; i++) {
            const yy = oy + height * (0.22 + i * 0.04);
            let prevX = ox;
            let prevY = yy;
            for (let x = 40; x <= width; x += 40) {
                const nx = ox + x;
                const ny = yy + Math.sin(timeSec * 0.6 + x * 0.01 + i) * height * 0.02;
                g.lineBetween(prevX, prevY, nx, ny);
                prevX = nx;
                prevY = ny;
            }
        }
    }
    if (themeId === 'nebula') {
        for (let i = 0; i < 6; i++) {
            const x = ox + hash01(i * 3 + 2) * width;
            const y = oy + hash01(i * 5 + 1) * height * 0.7;
            const col = i % 2 === 0 ? 0xff80c8 : 0x40e0d0;
            g.fillStyle(col, (0.12 + hash01(i) * 0.1) * alphaMul);
            g.fillEllipse(x, y, width * (0.25 + hash01(i + 4) * 0.25), height * (0.08 + hash01(i + 7) * 0.1));
        }
        for (let i = 0; i < 18; i++) {
            g.fillStyle(0xffffff, (0.35 + hash01(i + 20) * 0.4) * alphaMul);
            g.fillCircle(ox + hash01(i * 9) * width, oy + hash01(i * 11 + 3) * height * 0.75, 1 + hash01(i) * 1.8);
        }
    }
    if (themeId === 'void') {
        for (let i = 0; i < 40; i++) {
            const drift = ox + (((timeSec * (4 + hash01(i) * 10) + i * 17) % (width + 40)) - 20);
            const y = oy + hash01(i * 13) * height;
            g.fillStyle(0xa0c0ff, (0.15 + hash01(i + 2) * 0.35) * alphaMul);
            g.fillCircle(drift, y, 0.8 + hash01(i + 5) * 1.6);
        }
        const px = ox + width * 0.8;
        const py = oy + height * 0.28;
        const pr = Math.min(width, height) * 0.07;
        g.fillStyle(0x2a3850, 0.85 * alphaMul);
        g.fillCircle(px, py, pr);
        g.lineStyle(Math.max(2, pr * 0.18), 0x6a8098, 0.55 * alphaMul);
        // Approximate ring with a flat ellipse stroke via thin filled ring.
        g.strokeCircle(px, py, pr * 1.15);
        g.lineStyle(Math.max(1, pr * 0.1), 0x6a8098, 0.35 * alphaMul);
        g.strokeCircle(px, py, pr * 1.35);
    }

    g.fillStyle(shade(theme.bottom, 1.1), 0.1 * (1 - ambience * 0.6) * alphaMul);
    g.fillEllipse(ox + width / 2, oy + height * 0.88, width * 1.2, height * 0.28);
}

function drawParallaxClouds(
    g: Graphics,
    ox: number,
    oy: number,
    width: number,
    height: number,
    timeSec: number,
    colour: number,
    fade: number,
): void {
    if (fade < 0.04) return;
    const layers = [
        { speed: 6, y: 0.16, scale: 1.1, alpha: 0.22, count: 3 },
        { speed: 12, y: 0.28, scale: 0.85, alpha: 0.28, count: 4 },
        { speed: 20, y: 0.4, scale: 0.6, alpha: 0.2, count: 3 },
    ];
    for (let li = 0; li < layers.length; li++) {
        const layer = layers[li]!;
        for (let i = 0; i < layer.count; i++) {
            const seed = li * 20 + i * 7;
            const span = width + 220;
            const drift = ox + (((timeSec * layer.speed + seed * 37) % span) - 110);
            const y = oy + height * layer.y + hash01(seed) * height * 0.04;
            const w = width * (0.18 + hash01(seed + 1) * 0.16) * layer.scale;
            const h = height * (0.035 + hash01(seed + 2) * 0.03) * layer.scale;
            drawPuff(g, drift, y, w, h, colour, layer.alpha * fade);
        }
    }
}

function drawPuff(
    g: Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    colour: number,
    alpha: number,
): void {
    g.fillStyle(colour, alpha);
    g.fillEllipse(x, y, w, h);
    g.fillEllipse(x - w * 0.28, y + h * 0.1, w * 0.55, h * 0.85);
    g.fillEllipse(x + w * 0.3, y + h * 0.05, w * 0.5, h * 0.75);
    g.fillEllipse(x + w * 0.05, y - h * 0.25, w * 0.4, h * 0.7);
}

function drawStars(
    g: Graphics,
    ox: number,
    oy: number,
    width: number,
    height: number,
    timeSec: number,
    star: number,
    themeId: string,
): void {
    const count = Math.floor(24 + star * 50);
    for (let i = 0; i < count; i++) {
        const x = ox + hash01(i * 3 + 1) * width;
        const y = oy + hash01(i * 7 + 3) * height * 0.72;
        const twinkle = 0.45 + 0.55 * Math.sin(timeSec * (1.1 + hash01(i) * 2.2) + i);
        const a = star * twinkle * (0.3 + hash01(i + 9) * 0.7);
        const col = themeId === 'nebula' ? 0xffd0ff : themeId === 'sunset' ? 0xffe8c0 : 0xe8f0ff;
        g.fillStyle(col, a);
        g.fillCircle(x, y, 1 + hash01(i + 5) * 2);
    }
}

/** Floating island under the tower — grassy top, rocky taper, soft bob. */
export function drawFloatingIsland(
    g: Graphics,
    originX: number,
    originY: number,
    tileW: number,
    tileH: number,
    themeId: string,
    timeSec: number,
    fade: number,
): void {
    if (fade <= 0.02) return;
    const theme = themePalette(themeId);
    const bob = Math.sin(timeSec * 1.3) * 3;
    const y = originY + tileH * 0.65 + bob;

    // Soft contact shadow (single, under the island tip).
    g.fillStyle(0x000000, 0.22 * fade);
    g.fillEllipse(originX + tileW * 0.05, y + tileH * 1.15, tileW * 1.35, tileH * 0.28);

    // Rocky underside taper.
    g.fillStyle(darkenColour(theme.islandDark, 0.25), fade);
    g.fillPoints(
        [
            { x: originX - tileW * 1.05, y: y + tileH * 0.15 },
            { x: originX + tileW * 1.05, y: y + tileH * 0.15 },
            { x: originX + tileW * 0.1, y: y + tileH * 1.35 },
        ],
        true,
    );
    // Mid rock.
    g.fillStyle(theme.islandDark, fade);
    g.fillEllipse(originX, y + tileH * 0.2, tileW * 2.1, tileH * 0.85);

    // Grassy top.
    g.fillStyle(theme.islandLit, fade);
    g.fillEllipse(originX, y - tileH * 0.05, tileW * 1.85, tileH * 0.7);
    g.fillStyle(shade(theme.islandLit, 1.15), 0.55 * fade);
    g.fillEllipse(originX - tileW * 0.15, y - tileH * 0.18, tileW * 1.1, tileH * 0.35);

    // Hanging roots.
    g.lineStyle(Math.max(1, tileW * 0.03), darkenColour(theme.islandDark, 0.35), 0.55 * fade);
    for (let i = 0; i < 4; i++) {
        const rx = originX - tileW * 0.6 + i * tileW * 0.4;
        g.lineBetween(rx, y + tileH * 0.35, rx + (i % 2 === 0 ? -8 : 8), y + tileH * 0.95);
    }
}

export function stageName(stage: SkyStage, themeId = 'dawn'): string {
    if (themeId !== 'dawn') return themePalette(themeId).label;
    switch (stage) {
        case 'island':
            return 'Floating Isle';
        case 'sunset':
            return 'Sunset Ridge';
        case 'dusk':
            return 'Dusk Veil';
        case 'night':
            return 'Night Ascent';
        case 'space':
            return 'Open Space';
    }
}

/** Theme card art for Collection — same motifs as gameplay scenery. */
export function drawThemeCardArt(
    g: Graphics,
    themeId: string,
    x: number,
    y: number,
    w: number,
    h: number,
    timeSec: number,
    alpha = 1,
): void {
    const theme = themePalette(themeId);
    const stops = themeStops(theme, themeId, 0);
    const bands = 36;
    for (let i = 0; i < bands; i++) {
        const t = (i + 0.5) / bands;
        let c = stops[0]!.c;
        for (let s = 0; s < stops.length - 1; s++) {
            const aStop = stops[s]!;
            const bStop = stops[s + 1]!;
            if (t >= aStop.t && t <= bStop.t) {
                c = mix(aStop.c, bStop.c, (t - aStop.t) / Math.max(1e-6, bStop.t - aStop.t));
                break;
            }
            c = bStop.c;
        }
        g.fillStyle(c, alpha);
        g.fillRect(x, y + (h / bands) * i, w, Math.ceil(h / bands) + 1);
    }
    drawThemeScenery(
        g,
        x,
        y,
        w,
        h,
        themeId,
        theme,
        timeSec,
        0,
        theme.starBoost || (themeId === 'dawn' ? 0 : 0.4),
        alpha,
    );
}
