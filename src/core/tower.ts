import { BASE_SIZE } from './constants';
import { applyComboGrowth } from './growth';
import type { LevelModifiers } from './levels';
import { scoreForDrop } from './scoring';
import { sliceBlock } from './slice';
import { slideSpeed, slideTravel } from './speed';
import type { Axis, BlockRect, CutPiece, DropOutcome } from './types';

export interface TowerState {
    blocks: BlockRect[];
    height: number;
    score: number;
    bestScore: number;
    combo: number;
    perfects: number;
    axis: Axis;
    alive: boolean;
    sliderPos: number;
    sliderDir: 1 | -1;
    /** Elapsed run time (seconds). */
    elapsed: number;
    /** Moving-base phase. */
    basePhase: number;
}

export interface DropEvent {
    outcome: DropOutcome;
    cut: CutPiece | null;
    placed: BlockRect | null;
}

export interface TowerOptions {
    bestScore?: number;
    originalSize?: number;
    modifiers?: LevelModifiers;
    /** Extra speed multiplier (Daily). */
    speedMult?: number;
    wind?: number;
}

function nextAxis(axis: Axis): Axis {
    return axis === 'x' ? 'z' : 'x';
}

/** Pure tower controller — no Phaser, fully unit-testable. */
export class TowerGame {
    readonly originalSize: number;
    readonly modifiers: LevelModifiers;
    readonly extraSpeedMult: number;
    readonly wind: number;
    state: TowerState;

    constructor(options: TowerOptions | number = 0) {
        const opts: TowerOptions = typeof options === 'number' ? { bestScore: options } : options;
        this.originalSize = opts.originalSize ?? opts.modifiers?.startSize ?? BASE_SIZE;
        this.modifiers = opts.modifiers ?? {};
        this.extraSpeedMult = opts.speedMult ?? 1;
        this.wind = opts.wind ?? this.modifiers.wind ?? 0;
        this.state = this.fresh(opts.bestScore ?? 0);
    }

    fresh(bestScore = this.state?.bestScore ?? 0): TowerState {
        const size = this.originalSize;
        const base: BlockRect = { x: 0, z: 0, sizeX: size, sizeZ: size };
        return {
            blocks: [base],
            height: 0,
            score: 0,
            bestScore,
            combo: 0,
            perfects: 0,
            axis: 'x',
            alive: true,
            sliderPos: -slideTravel(size),
            sliderDir: 1,
            elapsed: 0,
            basePhase: 0,
        };
    }

    reset(bestScore?: number): void {
        this.state = this.fresh(bestScore ?? this.state.bestScore);
    }

    top(): BlockRect {
        return this.state.blocks[this.state.blocks.length - 1]!;
    }

    /** Base used for slicing — may oscillate when movingBase is on. */
    baseForSlice(): BlockRect {
        const top = this.top();
        if (!this.modifiers.movingBase) return top;
        const amp = Math.min(0.12, (this.state.axis === 'x' ? top.sizeZ : top.sizeX) * 0.15);
        const off = Math.sin(this.state.basePhase) * amp;
        // Oscillate on the inactive axis so the active slice still reads cleanly.
        if (this.state.axis === 'x') return { ...top, z: top.z + off };
        return { ...top, x: top.x + off };
    }

    /** Layer the sliding block occupies (always one above the current top). */
    movingLayer(): number {
        return this.state.height + 1;
    }

    movingBlock(): BlockRect {
        const top = this.baseForSlice();
        if (this.state.axis === 'x') {
            return { x: this.state.sliderPos, z: top.z, sizeX: top.sizeX, sizeZ: top.sizeZ };
        }
        return { x: top.x, z: this.state.sliderPos, sizeX: top.sizeX, sizeZ: top.sizeZ };
    }

    speed(): number {
        let mult = this.extraSpeedMult;
        const burstAt = this.modifiers.speedBurstAt;
        if (burstAt != null && this.state.height >= burstAt) {
            mult *= this.modifiers.speedMult ?? 2;
        }
        return slideSpeed(this.state.height) * mult;
    }

    travel(): number {
        const top = this.top();
        const size = this.state.axis === 'x' ? top.sizeX : top.sizeZ;
        return slideTravel(size);
    }

    timedOut(): boolean {
        const limit = this.modifiers.timeLimit;
        return limit != null && this.state.elapsed >= limit;
    }

    tick(dt: number): void {
        if (!this.state.alive) return;
        this.state.elapsed += dt;
        if (this.modifiers.movingBase) this.state.basePhase += dt * 1.7;

        const travel = this.travel();
        let pos = this.state.sliderPos + this.state.sliderDir * this.speed() * dt;
        // Wind pushes continuously along the slide axis.
        if (this.wind) pos += this.wind * dt;

        if (pos > travel) {
            pos = travel;
            this.state.sliderDir = -1;
        } else if (pos < -travel) {
            pos = -travel;
            this.state.sliderDir = 1;
        }
        this.state.sliderPos = pos;

        if (this.timedOut()) {
            this.state.alive = false;
        }
    }

    drop(): DropEvent {
        if (!this.state.alive) {
            return {
                outcome: {
                    kind: 'miss',
                    slice: { ok: false, placed: null, cut: null, offset: 0, perfect: false },
                    scoreDelta: 0,
                    combo: 0,
                    grew: false,
                },
                cut: null,
                placed: null,
            };
        }

        const moving = this.movingBlock();
        const base = this.baseForSlice();
        const slice = sliceBlock(moving, base, this.state.axis, this.state.height);

        if (!slice.ok || !slice.placed) {
            this.state.alive = false;
            this.state.combo = 0;
            return {
                outcome: {
                    kind: 'miss',
                    slice,
                    scoreDelta: 0,
                    combo: 0,
                    grew: false,
                },
                cut: null,
                placed: null,
            };
        }

        let placed = slice.placed;
        // Lock moving-base offset into the placed slab so the tower stays coherent.
        if (this.modifiers.movingBase) {
            if (this.state.axis === 'x') placed = { ...placed, z: base.z };
            else placed = { ...placed, x: base.x };
        }

        let combo = slice.perfect ? this.state.combo + 1 : 0;
        let grew = false;

        if (slice.perfect) {
            this.state.perfects += 1;
            const grown = applyComboGrowth(placed, this.state.axis, combo, this.originalSize);
            placed = grown.block;
            grew = grown.grew;
        }

        const scoreDelta = scoreForDrop(slice.perfect, combo);
        this.state.score += scoreDelta;
        if (this.state.score > this.state.bestScore) this.state.bestScore = this.state.score;
        this.state.combo = combo;
        this.state.blocks.push(placed);
        this.state.height += 1;

        this.state.axis = nextAxis(this.state.axis);
        const size = this.state.axis === 'x' ? placed.sizeX : placed.sizeZ;
        this.state.sliderPos = -slideTravel(size);
        this.state.sliderDir = 1;

        return {
            outcome: {
                kind: 'placed',
                slice: { ...slice, placed },
                scoreDelta,
                combo,
                grew,
            },
            cut: slice.cut,
            placed,
        };
    }

    continueAfterMiss(): void {
        this.state.alive = true;
        const top = this.top();
        const size = this.state.axis === 'x' ? top.sizeX : top.sizeZ;
        this.state.sliderPos = -slideTravel(size);
        this.state.sliderDir = 1;
        this.state.combo = 0;
    }
}
