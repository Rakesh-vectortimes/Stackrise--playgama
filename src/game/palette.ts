import { skinTint } from '../core/collection';

/** Default glass tower hues by height band. */
const GLASS_HUES = [
    0x6ec8ff,
    0x7ad6c4,
    0xa8e07a,
    0xf0c85a,
    0xf08a5a,
    0xe06aa8,
    0x9a7dff,
    0x6a9bff,
];

const NEON_HUES = [0x39ffb0, 0xff3fd4, 0x56f0ff, 0xd4ff3a, 0xff6a3a, 0xb44dff];
const CANDY_HUES = [0xff8ec8, 0xffb3e0, 0xff6ea8, 0xffc0de, 0xff5a9a, 0xffa0d0];
const CRYSTAL_HUES = [0xe8f8ff, 0xc5ecff, 0xa8e0ff, 0xd8f4ff, 0xb0e8ff, 0xf0fcff];
const GOLD_HUES = [0xffd27a, 0xffc04a, 0xffe0a0, 0xf0b040, 0xffcc66, 0xe8a030];

function pick(hues: number[], layer: number): number {
    return hues[((layer % hues.length) + hues.length) % hues.length]!;
}

export function blockColour(layer: number, skinId = 'glass'): number {
    switch (skinId) {
        case 'neon':
            return pick(NEON_HUES, layer);
        case 'candy':
            return pick(CANDY_HUES, layer);
        case 'crystal':
            return pick(CRYSTAL_HUES, layer);
        case 'gold':
            return pick(GOLD_HUES, layer);
        default:
            return pick(GLASS_HUES, layer);
    }
}

export function skinEdgeColour(skinId: string): number {
    return skinTint(skinId);
}

export function shade(colour: number, factor: number): number {
    const r = Math.min(255, Math.max(0, Math.round(((colour >> 16) & 0xff) * factor)));
    const g = Math.min(255, Math.max(0, Math.round(((colour >> 8) & 0xff) * factor)));
    const b = Math.min(255, Math.max(0, Math.round((colour & 0xff) * factor)));
    return (r << 16) | (g << 8) | b;
}

export function blend(a: number, b: number, t: number): number {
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
