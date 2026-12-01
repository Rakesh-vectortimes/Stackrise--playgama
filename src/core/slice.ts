import { PERFECT_TOLERANCE_FRACTION, PERFECT_TOLERANCE_HEIGHT, PERFECT_TOLERANCE_MIN } from './constants';
import type { Axis, BlockRect, CutPiece, SliceResult } from './types';

function axisCentre(b: BlockRect, axis: Axis): number {
    return axis === 'x' ? b.x : b.z;
}

function axisSize(b: BlockRect, axis: Axis): number {
    return axis === 'x' ? b.sizeX : b.sizeZ;
}

function withAxis(b: BlockRect, axis: Axis, centre: number, size: number): BlockRect {
    if (axis === 'x') return { ...b, x: centre, sizeX: size };
    return { ...b, z: centre, sizeZ: size };
}

/** Perfect tolerance shrinks gently with tower height. */
export function perfectTolerance(size: number, height: number): number {
    const t = Math.min(1, Math.max(0, height / PERFECT_TOLERANCE_HEIGHT));
    const frac = PERFECT_TOLERANCE_FRACTION + (PERFECT_TOLERANCE_MIN - PERFECT_TOLERANCE_FRACTION) * t;
    return size * frac;
}

/**
 * Slice the moving block against the base on the active axis.
 * Keep the overlap; emit a cut piece for the overhang. No overlap → miss.
 */
export function sliceBlock(
    moving: BlockRect,
    base: BlockRect,
    axis: Axis,
    height: number,
): SliceResult {
    const mC = axisCentre(moving, axis);
    const bC = axisCentre(base, axis);
    const mS = axisSize(moving, axis);
    const bS = axisSize(base, axis);
    const offset = mC - bC;

    const m0 = mC - mS / 2;
    const m1 = mC + mS / 2;
    const b0 = bC - bS / 2;
    const b1 = bC + bS / 2;

    const o0 = Math.max(m0, b0);
    const o1 = Math.min(m1, b1);
    const overlap = o1 - o0;

    if (overlap <= 1e-9) {
        return { ok: false, placed: null, cut: null, offset, perfect: false };
    }

    const tol = perfectTolerance(bS, height);
    const perfect = Math.abs(offset) <= tol;

    if (perfect) {
        // Snap to base centre / size on the active axis (other axis already matches).
        const placed = withAxis(moving, axis, bC, bS);
        return { ok: true, placed, cut: null, offset, perfect: true };
    }

    const placedCentre = (o0 + o1) / 2;
    const placed = withAxis(moving, axis, placedCentre, overlap);

    let cut: CutPiece | null = null;
    // Overhang on the low side of the moving slab.
    if (m0 < o0 - 1e-9) {
        const cutSize = o0 - m0;
        const cutCentre = m0 + cutSize / 2;
        cut = {
            rect: withAxis(moving, axis, cutCentre, cutSize),
            side: -1,
            axis,
        };
    } else if (m1 > o1 + 1e-9) {
        const cutSize = m1 - o1;
        const cutCentre = o1 + cutSize / 2;
        cut = {
            rect: withAxis(moving, axis, cutCentre, cutSize),
            side: 1,
            axis,
        };
    }

    return { ok: true, placed, cut, offset, perfect: false };
}

/** Interval helpers exposed for tests. */
export function intervalOverlap(
    a0: number,
    a1: number,
    b0: number,
    b1: number,
): number {
    return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}
