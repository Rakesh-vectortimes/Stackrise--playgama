import type { Graphics } from 'phaser';
import { layerBottomY } from '../core/iso';
import { project, sideDepth, topFace, type IsoMetrics } from '../core/iso';
import type { BlockRect } from '../core/types';
import { blockColour, shade, skinEdgeColour } from './palette';

/** Solid shaded isometric slab — no see-through faces. */
export function drawBlock(
    g: Graphics,
    rect: BlockRect,
    layer: number,
    m: IsoMetrics,
    alpha = 1,
    colourOverride?: number,
    skinId = 'glass',
    shinePhase = 0,
): void {
    // Solid faces — never see-through (cut pieces pass their own alpha).
    const a = Math.min(1, Math.max(0.97, alpha));
    const base = colourOverride ?? blockColour(layer, skinId);
    const colour =
        skinId === 'neon' ? shade(base, 0.35) : skinId === 'glass' ? shade(base, 0.92) : base;
    const topC = shade(colour, skinId === 'crystal' ? 1.28 : skinId === 'gold' ? 1.2 : 1.14);
    const leftC = shade(colour, skinId === 'neon' ? 0.55 : 0.68);
    const rightC = shade(colour, skinId === 'neon' ? 0.7 : 0.86);
    const edge = skinEdgeColour(skinId);

    const face = topFace(rect, layer, m);
    const depth = sideDepth(m);
    const hx = rect.sizeX / 2;
    const hz = rect.sizeZ / 2;
    const y0 = layerBottomY(layer);

    const bl = project(rect.x - hx, rect.z + hz, y0, m);
    const br = project(rect.x + hx, rect.z + hz, y0, m);
    const bf = project(rect.x + hx, rect.z - hz, y0, m);

    const tFar = face[0]!;
    const tRight = face[1]!;
    const tNear = face[2]!;
    const tLeft = face[3]!;

    // Left face (solid).
    g.fillStyle(leftC, a);
    g.fillPoints(
        [
            { x: tLeft.x, y: tLeft.y },
            { x: tNear.x, y: tNear.y },
            { x: br.x, y: br.y },
            { x: bl.x, y: bl.y },
        ],
        true,
    );

    // Right face (solid).
    g.fillStyle(rightC, a);
    g.fillPoints(
        [
            { x: tNear.x, y: tNear.y },
            { x: tRight.x, y: tRight.y },
            { x: bf.x, y: bf.y },
            { x: br.x, y: br.y },
        ],
        true,
    );

    // Top face (solid).
    g.fillStyle(topC, a);
    g.fillPoints(
        [
            { x: tFar.x, y: tFar.y },
            { x: tRight.x, y: tRight.y },
            { x: tNear.x, y: tNear.y },
            { x: tLeft.x, y: tLeft.y },
        ],
        true,
    );

    const lw = Math.max(1.5, m.tileW * 0.022);

    if (skinId === 'glass') {
        // Bright top-edge + diagonal reflection streak.
        g.lineStyle(Math.max(2, lw * 1.4), 0xffffff, 0.85 * a);
        g.strokePoints(
            [
                { x: tFar.x, y: tFar.y },
                { x: tRight.x, y: tRight.y },
                { x: tNear.x, y: tNear.y },
                { x: tLeft.x, y: tLeft.y },
            ],
            true,
        );
        g.lineStyle(Math.max(1.5, lw), 0xffffff, 0.55 * a);
        g.lineBetween(
            tFar.x * 0.65 + tLeft.x * 0.35,
            tFar.y * 0.65 + tLeft.y * 0.35,
            tRight.x * 0.55 + tNear.x * 0.45,
            tRight.y * 0.55 + tNear.y * 0.45,
        );
        g.fillStyle(0xffffff, 0.12 * a);
        g.fillPoints(
            [
                { x: tFar.x, y: tFar.y },
                { x: tFar.x * 0.5 + tRight.x * 0.5, y: tFar.y * 0.5 + tRight.y * 0.5 },
                { x: tNear.x * 0.35 + tLeft.x * 0.65, y: tNear.y * 0.35 + tLeft.y * 0.65 },
                { x: tLeft.x, y: tLeft.y },
            ],
            true,
        );
    } else if (skinId === 'neon') {
        // Glow on ALL visible edges: top rhombus + verticals.
        const glow = edge;
        g.lineStyle(Math.max(3, lw * 2.2), glow, 0.55 * a);
        strokeAllEdges(g, tFar, tRight, tNear, tLeft, bl, br, bf);
        g.lineStyle(Math.max(1.5, lw * 1.1), 0xffffff, 0.75 * a);
        strokeAllEdges(g, tFar, tRight, tNear, tLeft, bl, br, bf);
    } else if (skinId === 'candy') {
        // Glossy pink body with mint stripe on top.
        g.fillStyle(0x7dffc8, 0.35 * a);
        g.fillPoints(
            [
                { x: tFar.x * 0.7 + tLeft.x * 0.3, y: tFar.y * 0.7 + tLeft.y * 0.3 },
                { x: tFar.x * 0.7 + tRight.x * 0.3, y: tFar.y * 0.7 + tRight.y * 0.3 },
                { x: tNear.x * 0.55 + tRight.x * 0.45, y: tNear.y * 0.55 + tRight.y * 0.45 },
                { x: tNear.x * 0.55 + tLeft.x * 0.45, y: tNear.y * 0.55 + tLeft.y * 0.45 },
            ],
            true,
        );
        g.lineStyle(Math.max(2, lw * 1.3), 0xffffff, 0.7 * a);
        g.strokePoints(
            [
                { x: tFar.x, y: tFar.y },
                { x: tRight.x, y: tRight.y },
                { x: tNear.x, y: tNear.y },
                { x: tLeft.x, y: tLeft.y },
            ],
            true,
        );
        g.fillStyle(0xffffff, 0.3 * a);
        g.fillCircle(tFar.x * 0.55 + tNear.x * 0.45, tFar.y * 0.55 + tNear.y * 0.45, m.tileW * 0.06);
    } else if (skinId === 'crystal') {
        g.lineStyle(Math.max(2, lw * 1.2), 0xffffff, 0.9 * a);
        g.strokePoints(
            [
                { x: tFar.x, y: tFar.y },
                { x: tRight.x, y: tRight.y },
                { x: tNear.x, y: tNear.y },
                { x: tLeft.x, y: tLeft.y },
            ],
            true,
        );
        g.lineStyle(Math.max(1, lw), edge, 0.75 * a);
        g.lineBetween(tFar.x, tFar.y, tNear.x, tNear.y);
        g.lineBetween(tLeft.x, tLeft.y, tRight.x, tRight.y);
        g.lineBetween(tFar.x, tFar.y, (tLeft.x + tRight.x) * 0.5, (tLeft.y + tRight.y) * 0.5);
    } else if (skinId === 'gold') {
        g.lineStyle(Math.max(2, lw * 1.4), shade(edge, 1.2), 0.95 * a);
        g.strokePoints(
            [
                { x: tFar.x, y: tFar.y },
                { x: tRight.x, y: tRight.y },
                { x: tNear.x, y: tNear.y },
                { x: tLeft.x, y: tLeft.y },
            ],
            true,
        );
        // Moving metallic shine across the top face.
        const s = (Math.sin(shinePhase) + 1) * 0.5;
        const sx0 = tFar.x * (1 - s) + tLeft.x * s;
        const sy0 = tFar.y * (1 - s) + tLeft.y * s;
        const sx1 = tRight.x * (1 - s) + tNear.x * s;
        const sy1 = tRight.y * (1 - s) + tNear.y * s;
        g.lineStyle(Math.max(2, lw * 1.6), 0xfff6d0, 0.7 * a);
        g.lineBetween(sx0, sy0, sx1, sy1);
        g.fillStyle(0xfff0c8, 0.22 * a);
        g.fillPoints(
            [
                { x: tFar.x, y: tFar.y },
                { x: (tFar.x + tRight.x) * 0.5, y: (tFar.y + tRight.y) * 0.5 },
                { x: (tNear.x + tLeft.x) * 0.5, y: (tNear.y + tLeft.y) * 0.5 },
                { x: tLeft.x, y: tLeft.y },
            ],
            true,
        );
    } else {
        g.lineStyle(Math.max(1.5, lw), shade(base, 1.35), 0.55 * a);
        g.strokePoints(
            [
                { x: tFar.x, y: tFar.y },
                { x: tRight.x, y: tRight.y },
                { x: tNear.x, y: tNear.y },
                { x: tLeft.x, y: tLeft.y },
            ],
            true,
        );
    }

    // Soft silhouette (helps depth without looking muddy).
    g.lineStyle(Math.max(1, lw * 0.7), 0x0a1220, 0.22 * a);
    g.strokePoints(
        [
            { x: tLeft.x, y: tLeft.y },
            { x: bl.x, y: bl.y },
            { x: br.x, y: br.y },
            { x: bf.x, y: bf.y },
            { x: tRight.x, y: tRight.y },
        ],
        false,
    );

    void depth;
}

function strokeAllEdges(
    g: Graphics,
    tFar: { x: number; y: number },
    tRight: { x: number; y: number },
    tNear: { x: number; y: number },
    tLeft: { x: number; y: number },
    bl: { x: number; y: number },
    br: { x: number; y: number },
    bf: { x: number; y: number },
): void {
    g.strokePoints(
        [
            { x: tFar.x, y: tFar.y },
            { x: tRight.x, y: tRight.y },
            { x: tNear.x, y: tNear.y },
            { x: tLeft.x, y: tLeft.y },
        ],
        true,
    );
    g.lineBetween(tLeft.x, tLeft.y, bl.x, bl.y);
    g.lineBetween(tNear.x, tNear.y, br.x, br.y);
    g.lineBetween(tRight.x, tRight.y, bf.x, bf.y);
    g.lineBetween(bl.x, bl.y, br.x, br.y);
    g.lineBetween(br.x, br.y, bf.x, bf.y);
}

export function drawCutPiece(
    g: Graphics,
    rect: BlockRect,
    layer: number,
    m: IsoMetrics,
    alpha: number,
    offsetY: number,
    spin: number,
    skinId = 'glass',
): void {
    const spun: IsoMetrics = {
        ...m,
        originX: m.originX + Math.sin(spin) * m.tileW * 0.08,
        originY: m.originY + offsetY,
    };
    drawBlock(g, rect, layer, spun, Math.max(0.9, alpha), undefined, skinId);
}

/** Mini stack for Collection / shop previews — reuses real skin renderer. */
export function drawSkinStackPreview(
    g: Graphics,
    skinId: string,
    cx: number,
    cy: number,
    scale: number,
    timeSec: number,
    layers = 4,
): void {
    const bob = Math.sin(timeSec * 2.1) * scale * 0.04;
    const m: IsoMetrics = {
        tileW: scale * 0.9,
        tileH: scale * 0.46,
        layerH: scale * 1.1,
        originX: cx,
        originY: cy + bob + scale * 0.55,
    };
    // Soft spotlight.
    g.fillStyle(0xffffff, 0.1);
    g.fillEllipse(cx, cy + scale * 0.35, scale * 2.2, scale * 0.7);
    g.fillStyle(0xffffff, 0.06);
    g.fillEllipse(cx, cy + scale * 0.2, scale * 1.5, scale * 0.45);

    for (let i = 0; i < layers; i++) {
        const wobble = Math.sin(timeSec * 1.4 + i) * 0.03;
        drawBlock(
            g,
            { x: wobble, z: -wobble * 0.4, sizeX: 1 - i * 0.04, sizeZ: 1 - i * 0.04 },
            i,
            m,
            1,
            undefined,
            skinId,
            timeSec * 3,
        );
    }
}
