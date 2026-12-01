import type { Scene } from 'phaser';
import { blockColour } from './palette';

interface Spark {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    max: number;
    colour: number;
    size: number;
}

/** Lightweight pooled sparkles for perfect drops (no Phaser particle system overhead). */
export class SparkPool {
    private sparks: Spark[] = [];
    private g: Phaser.GameObjects.Graphics;

    constructor(scene: Scene) {
        this.g = scene.add.graphics().setDepth(50);
    }

    burst(x: number, y: number, layer: number, count = 14, skinId = 'glass'): void {
        const colour = blockColour(layer, skinId);
        for (let i = 0; i < count; i++) {
            const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
            const spd = 40 + Math.random() * 120;
            this.sparks.push({
                x,
                y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 40,
                life: 0,
                max: 0.35 + Math.random() * 0.35,
                colour,
                size: 1.5 + Math.random() * 2.5,
            });
        }
    }

    update(dt: number): void {
        for (const s of this.sparks) {
            s.life += dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.vy += 180 * dt;
        }
        this.sparks = this.sparks.filter((s) => s.life < s.max);
        this.g.clear();
        for (const s of this.sparks) {
            const a = 1 - s.life / s.max;
            this.g.fillStyle(s.colour, a);
            this.g.fillCircle(s.x, s.y, s.size * a);
        }
    }

    graphics(): Phaser.GameObjects.Graphics {
        return this.g;
    }

    destroy(): void {
        this.g.destroy();
        this.sparks = [];
    }
}
