/** Active slide / slice axis in tower space. */
export type Axis = 'x' | 'z';

/** Axis-aligned slab in tower coordinates (centres + full extents). */
export interface BlockRect {
    x: number;
    z: number;
    sizeX: number;
    sizeZ: number;
}

export interface CutPiece {
    rect: BlockRect;
    /** Sign of overhang relative to the kept piece (+1 / -1 on the active axis). */
    side: 1 | -1;
    axis: Axis;
}

export interface SliceResult {
    ok: boolean;
    placed: BlockRect | null;
    cut: CutPiece | null;
    /** Centre offset on the active axis (moving − base). */
    offset: number;
    perfect: boolean;
}

export interface DropOutcome {
    kind: 'placed' | 'miss';
    slice: SliceResult;
    scoreDelta: number;
    combo: number;
    grew: boolean;
}

export type GameMode = 'endless' | 'sky' | 'daily';
