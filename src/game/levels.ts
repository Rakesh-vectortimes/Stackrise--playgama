import type { SkyLevel } from '../core/levels';
import { validateLevel } from '../core/levels';

let catalog: SkyLevel[] | null = null;

function asset(path: string): string {
    // Relative so subfolder / zip hosting works.
    return `./${path.replace(/^\.\//, '')}`;
}

export async function loadCatalog(): Promise<SkyLevel[]> {
    if (catalog) return catalog;
    try {
        const res = await fetch(asset('levels/catalog.json'));
        if (!res.ok) throw new Error(`catalog ${res.status}`);
        const data = (await res.json()) as { levels: SkyLevel[] };
        catalog = (data.levels ?? []).filter((l) => validateLevel(l).length === 0);
        return catalog;
    } catch (err) {
        console.warn('[levels] catalog load failed', err);
        catalog = [];
        return catalog;
    }
}

export function getCatalogSync(): SkyLevel[] {
    return catalog ?? [];
}

export function getLevel(id: number): SkyLevel | undefined {
    return getCatalogSync().find((l) => l.id === id);
}
