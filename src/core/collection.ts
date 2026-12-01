export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface UnlockItem {
    id: string;
    name: string;
    /** Coin cost shown in the shop (0 = free starter). */
    cost: number;
    kind: 'skin' | 'theme';
    /** Short hype line under the name. */
    blurb: string;
    /** Preview swatch colours (skins: face hues, themes: [top, bottom]). */
    preview: number[];
    rarity: Rarity;
}

export const RARITY_FRAME: Record<Rarity, number> = {
    common: 0x8a96a8,
    rare: 0x4aa0ff,
    epic: 0xb45aff,
    legendary: 0xf0c85a,
};

export const RARITY_LABEL: Record<Rarity, string> = {
    common: 'Common',
    rare: 'Rare',
    epic: 'Epic',
    legendary: 'Legendary',
};

/**
 * Coin ladder — cheap → flashy so players relate spend to spectacle.
 * Starter free, then 50 / 100 / 200 / 400 (skins) and 50 / 150 / 250 / 500 (themes).
 */
export const SKINS: UnlockItem[] = [
    {
        id: 'glass',
        name: 'Glass',
        cost: 0,
        kind: 'skin',
        blurb: 'Clean starter slabs',
        preview: [0x6ec8ff, 0x7ad6c4, 0xa8e07a],
        rarity: 'common',
    },
    {
        id: 'neon',
        name: 'Neon',
        cost: 50,
        kind: 'skin',
        blurb: 'Arcade glow edges',
        preview: [0x39ffb0, 0xff3fd4, 0x56f0ff],
        rarity: 'rare',
    },
    {
        id: 'candy',
        name: 'Candy',
        cost: 100,
        kind: 'skin',
        blurb: 'Sugar-gloss pinks',
        preview: [0xff8ec8, 0xff5a9a, 0xffc0de],
        rarity: 'epic',
    },
    {
        id: 'crystal',
        name: 'Crystal',
        cost: 200,
        kind: 'skin',
        blurb: 'Icy facet shine',
        preview: [0xe8f8ff, 0xa8e0ff, 0xffffff],
        rarity: 'epic',
    },
    {
        id: 'gold',
        name: 'Gold',
        cost: 400,
        kind: 'skin',
        blurb: 'Premium metal finish',
        preview: [0xffd27a, 0xffc04a, 0xfff0c8],
        rarity: 'legendary',
    },
];

export const THEMES: UnlockItem[] = [
    {
        id: 'dawn',
        name: 'Dawn Isle',
        cost: 0,
        kind: 'theme',
        blurb: 'Warm island sky',
        preview: [0x243a5e, 0xd4895c],
        rarity: 'common',
    },
    {
        id: 'sunset',
        name: 'Sunset',
        cost: 50,
        kind: 'theme',
        blurb: 'Purple → fire horizon',
        preview: [0x4a1f4e, 0xff7a3a],
        rarity: 'rare',
    },
    {
        id: 'night',
        name: 'Night Ascent',
        cost: 150,
        kind: 'theme',
        blurb: 'Starry deep blue',
        preview: [0x060b1c, 0x1a3058],
        rarity: 'epic',
    },
    {
        id: 'nebula',
        name: 'Nebula',
        cost: 250,
        kind: 'theme',
        blurb: 'Cosmic violet wash',
        preview: [0x1a0530, 0x7a3ab8],
        rarity: 'epic',
    },
    {
        id: 'void',
        name: 'Deep Void',
        cost: 500,
        kind: 'theme',
        blurb: 'Abyss black space',
        preview: [0x010208, 0x101820],
        rarity: 'legendary',
    },
];

/** Strong skin accent used for glow / highlights. */
export function skinTint(skinId: string): number {
    switch (skinId) {
        case 'neon':
            return 0x39ffb0;
        case 'candy':
            return 0xff6eb4;
        case 'crystal':
            return 0xb8f0ff;
        case 'gold':
            return 0xffc857;
        default:
            return 0xffffff;
    }
}

export interface ThemePalette {
    top: number;
    bottom: number;
    cloud: number;
    islandDark: number;
    islandLit: number;
    starBoost: number;
    label: string;
}

/** Full sky remaps — must read differently from Dawn at height 0. */
export function themePalette(themeId: string): ThemePalette {
    switch (themeId) {
        case 'sunset':
            return {
                top: 0x4a1f4e,
                bottom: 0xff7a3a,
                cloud: 0xffc4a0,
                islandDark: 0x4a2a28,
                islandLit: 0x8a5040,
                starBoost: 0.08,
                label: 'Sunset',
            };
        case 'night':
            return {
                top: 0x060b1c,
                bottom: 0x1a3058,
                cloud: 0x6a7a9a,
                islandDark: 0x142030,
                islandLit: 0x2a4058,
                starBoost: 0.85,
                label: 'Night Ascent',
            };
        case 'nebula':
            return {
                top: 0x1a0530,
                bottom: 0x7a3ab8,
                cloud: 0xe0a0ff,
                islandDark: 0x2a1848,
                islandLit: 0x5a3a88,
                starBoost: 0.7,
                label: 'Nebula',
            };
        case 'void':
            return {
                top: 0x010208,
                bottom: 0x101820,
                cloud: 0x2a3440,
                islandDark: 0x0a1018,
                islandLit: 0x1a2830,
                starBoost: 1,
                label: 'Deep Void',
            };
        default:
            return {
                top: 0x243a5e,
                bottom: 0xd4895c,
                cloud: 0xf2e8d5,
                islandDark: 0x2d4a3e,
                islandLit: 0x3d6b52,
                starBoost: 0,
                label: 'Dawn Isle',
            };
    }
}

export function themeSkyBias(themeId: string): { top: number; bottom: number } | null {
    if (themeId === 'dawn') return null;
    const p = themePalette(themeId);
    return { top: p.top, bottom: p.bottom };
}

export function findUnlock(id: string): UnlockItem | undefined {
    return SKINS.find((s) => s.id === id) ?? THEMES.find((t) => t.id === id);
}
