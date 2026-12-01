import { BLOCK_HEIGHT } from './constants';
import type { BlockRect } from './types';

/** Screen projection of a tower-space point. */
export interface ScreenPt {
    x: number;
    y: number;
}

export interface IsoMetrics {
    /** Half-width of a unit square projected (pixels). */
    tileW: number;
    /** Half-height of a unit square projected (pixels). */
    tileH: number;
    /** Pixel height of one block layer. */
    layerH: number;
    originX: number;
    originY: number;
}

export function project(x: number, z: number, y: number, m: IsoMetrics): ScreenPt {
    return {
        x: (x - z) * m.tileW + m.originX,
        y: (x + z) * m.tileH - y * m.layerH + m.originY,
    };
}

/** Tower-space Y of a layer's bottom face. */
export function layerBottomY(layer: number): number {
    return layer * BLOCK_HEIGHT;
}

/** Tower-space Y of a layer's top face. */
export function layerTopY(layer: number): number {
    return (layer + 1) * BLOCK_HEIGHT;
}

/**
 * Layer index for the sliding block when tower height is `height`
 * (height 0 = base only → slider on layer 1).
 */
export function movingLayerIndex(height: number): number {
    return Math.max(0, height) + 1;
}

/** Four top-face corners of a slab at layer `layer` (y index). */
export function topFace(rect: BlockRect, layer: number, m: IsoMetrics): ScreenPt[] {
    const hx = rect.sizeX / 2;
    const hz = rect.sizeZ / 2;
    const yTop = layerTopY(layer);
    return [
        project(rect.x - hx, rect.z - hz, yTop, m), // far
        project(rect.x + hx, rect.z - hz, yTop, m), // right
        project(rect.x + hx, rect.z + hz, yTop, m), // near
        project(rect.x - hx, rect.z + hz, yTop, m), // left
    ];
}

/** Vertical depth of the block sides in screen space. */
export function sideDepth(m: IsoMetrics): number {
    return m.layerH * BLOCK_HEIGHT;
}

/** Screen-Y of a layer's top face at tower origin (lower number = higher on screen). */
export function layerTopScreenY(layer: number, m: IsoMetrics): number {
    return project(0, 0, layerTopY(layer), m).y;
}

export function defaultMetrics(viewW: number, viewH: number): IsoMetrics {
    const scale = Math.min(viewW, viewH) * 0.22;
    return {
        tileW: scale * 0.92,
        tileH: scale * 0.48,
        layerH: scale * 1.15,
        originX: viewW * 0.5,
        // Height 0: tower top ~62% down so island stays visible.
        originY: viewH * 0.62,
    };
}
