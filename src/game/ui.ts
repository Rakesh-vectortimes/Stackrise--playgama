import type { Scene } from 'phaser';
import type { Layout } from './layout';
import { u } from './layout';
import { pixelRatio } from './screen';

export function makeLabel(
    scene: Scene,
    x: number,
    y: number,
    text: string,
    size: number,
    colour: string,
    style: 'plain' | 'bold' = 'plain',
): Phaser.GameObjects.Text {
    const t = scene.add
        .text(x, y, text, {
            fontFamily: '"Segoe UI", system-ui, sans-serif',
            fontSize: `${size}px`,
            color: colour,
            fontStyle: style === 'bold' ? 'bold' : 'normal',
        })
        .setOrigin(0.5);
    // High text resolution can OOM/crash Canvas in headless Chromium.
    if (!navigator.webdriver) t.setResolution(pixelRatio());
    return t;
}

export interface ButtonStyle {
    fill?: number;
    stroke?: number;
    textColour?: string;
    /** Slightly taller / wider primary CTA. */
    accent?: boolean;
}

export function makeButton(
    scene: Scene,
    layout: Layout,
    x: number,
    y: number,
    label: string,
    onClick: () => void,
    style: ButtonStyle = {},
): Phaser.GameObjects.Container {
    const maxW = Math.max(
        u(layout, 140),
        layout.width - layout.safeLeft - layout.safeRight - u(layout, 32),
    );
    const accent = !!style.accent;
    const bw = Math.min(u(layout, accent ? 260 : 230), maxW);
    const bh = Math.max(
        u(layout, accent ? 50 : 44),
        Math.min(u(layout, accent ? 58 : 52), Math.round(layout.height * (accent ? 0.068 : 0.06))),
    );
    const fill = style.fill ?? (accent ? 0x2f7a4e : 0x2a4060);
    const stroke = style.stroke ?? (accent ? 0xa8e07a : 0x6ec8ff);
    const textColour = style.textColour ?? (accent ? '#f5ffe8' : '#f2e8d5');
    const bg = scene.add
        .rectangle(0, 0, bw, bh, fill, 0.96)
        .setStrokeStyle(Math.max(1, u(layout, accent ? 3 : 2)), stroke, accent ? 0.95 : 0.75);
    const text = makeLabel(
        scene,
        0,
        0,
        label,
        Math.min(u(layout, accent ? 17 : 18), Math.round(bh * 0.4)),
        textColour,
        'bold',
    );
    const c = scene.add.container(x, y, [bg, text]);
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerup', onClick);
    return c;
}

/** Brief floating toast near the top. */
export function showToast(scene: Scene, layout: Layout, message: string, colour = '#b8ecff'): void {
    const y = layout.safeTop + u(layout, 120);
    const t = makeLabel(scene, layout.width / 2, y, message, u(layout, 18), colour, 'bold').setDepth(300).setAlpha(0);
    scene.tweens.add({
        targets: t,
        alpha: 1,
        y: y - u(layout, 12),
        duration: 220,
        yoyo: true,
        hold: 700,
        onComplete: () => t.destroy(),
    });
}
