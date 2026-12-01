import { Scene } from 'phaser';
import { generateDaily, nextStreak, type DailyChallenge } from '../../core/daily';
import { BLOCK_HEIGHT } from '../../core/constants';
import {
    defaultMetrics,
    layerTopScreenY,
    layerTopY,
    project,
    type IsoMetrics,
} from '../../core/iso';
import { evaluateStars, goalMet, type SkyLevel } from '../../core/levels';
import { shardsForRun } from '../../core/scoring';
import { TowerGame } from '../../core/tower';
import type { BlockRect, CutPiece } from '../../core/types';
import {
    playCut,
    playDrop,
    playMilestone,
    playMiss,
    playNewBest,
    playPerfect,
    playUi,
    resumeAudio,
} from '../audio';
import { drawBlock, drawCutPiece } from '../blocks';
import { isRewardedSupported, onRewardedState, showInterstitial, showRewarded } from '../bridge';
import { computeLayout, u, type Layout } from '../layout';
import { getLevel, loadCatalog } from '../levels';
import { fadeIn, goTo } from '../nav';
import { clearAdPauseReasons } from '../pause';
import { SparkPool } from '../particles';
import {
    addShards,
    getProgress,
    recordDailyScore,
    setBestEndless,
    setLevelStars,
} from '../progress';
import { maybeVibrate } from '../settings';
import { drawFloatingIsland, drawSkyBackdrop, stageName, type SkyPalette } from '../sky';
import { makeButton, makeLabel, showToast } from '../ui';

interface FallingCut {
    rect: BlockRect;
    layer: number;
    age: number;
    spin: number;
    vy: number;
}

/** Shadow of the sliding slab cast onto the current top face. */
function projectShadow(
    moving: BlockRect,
    top: BlockRect,
    topLayer: number,
    m: IsoMetrics,
): { x: number; y: number; w: number; h: number } {
    const y = layerTopY(topLayer);
    const pt = project(moving.x, moving.z, y, m);
    const w = m.tileW * Math.min(moving.sizeX, top.sizeX) * 0.9;
    const h = m.tileH * Math.min(moving.sizeZ, top.sizeZ) * 0.55;
    return { x: pt.x, y: pt.y + m.tileH * 0.08, w, h };
}

interface PlayData {
    mode?: 'endless' | 'sky' | 'daily';
    bestScore?: number;
    levelId?: number;
}

export class PlayScene extends Scene {
    private tower!: TowerGame;
    private metrics!: IsoMetrics;
    private layout!: Layout;
    private worldG!: Phaser.GameObjects.Graphics;
    private uiScore!: Phaser.GameObjects.Text;
    private uiBest!: Phaser.GameObjects.Text;
    private uiCombo!: Phaser.GameObjects.Text;
    private uiStage!: Phaser.GameObjects.Text;
    private pauseBtn!: Phaser.GameObjects.Container;
    private pauseHit!: Phaser.GameObjects.Arc;
    private pauseLabel!: Phaser.GameObjects.Text;
    private hudLayer: Phaser.GameObjects.GameObject[] = [];
    private uiCamera!: Phaser.Cameras.Scene2D.Camera;
    private overlay?: Phaser.GameObjects.Container;
    private falling: FallingCut[] = [];
    private sparks!: SparkPool;
    private cameraY = 0;
    private targetCameraY = 0;
    private dropping = false;
    private gameOver = false;
    private levelWon = false;
    private bestScore = 0;
    private mode: 'endless' | 'sky' | 'daily' = 'endless';
    private levelId = 1;
    private level: SkyLevel | null = null;
    private daily: DailyChallenge | null = null;
    private squash = 1;
    private ringPulse = 0;
    private startedAt = 0;
    private timeSec = 0;
    private sky!: SkyPalette;
    private lastMilestone = 0;
    private announcedBest = false;
    private continueUsed = false;
    private awaitingReward = false;
    private rewardGranted = false;
    /** Defer game-over interstitial while a continue CTA is offered / after rewarded. */
    private pendingGameOverInterstitial = false;
    private shardsEarned = 0;
    private skinId = 'glass';
    private themeId = 'dawn';
    private pauseTap = false;
    /** Blocks end-screen taps until the miss/clear gesture fully ends. */
    private overlayInputReady = false;
    /** Guards async bootRun against scene restarts mid-await. */
    private bootToken = 0;
    private stageFade = 1;
    private stageShownAt = 0;

    constructor() {
        super('Play');
    }

    init(data: PlayData): void {
        this.mode = data.mode ?? 'endless';
        this.levelId = data.levelId ?? 1;
        this.bestScore =
            data.bestScore ??
            (this.mode === 'daily' ? getProgress().daily.best : getProgress().bestEndless);
        this.falling = [];
        this.gameOver = false;
        this.levelWon = false;
        this.dropping = false;
        this.pauseTap = false;
        this.overlayInputReady = false;
        // Scene restart destroys display objects but leaves this reference truthy —
        // that froze the slider after Next / Home → Play.
        this.overlay = undefined;
        this.cameraY = 0;
        this.targetCameraY = 0;
        this.squash = 1;
        this.ringPulse = 0;
        this.startedAt = performance.now();
        this.timeSec = 0;
        this.stageFade = 1;
        this.stageShownAt = performance.now();
        this.lastMilestone = 0;
        this.announcedBest = false;
        this.continueUsed = false;
        this.awaitingReward = false;
        this.rewardGranted = false;
        this.pendingGameOverInterstitial = false;
        this.shardsEarned = 0;
        this.level = null;
        this.daily = null;
        const p = getProgress();
        this.skinId = p.equippedSkin;
        this.themeId = p.equippedTheme;
    }

    create(): void {
        fadeIn(this);
        void this.bootRun();
    }

    private async bootRun(): Promise<void> {
        const bootToken = ++this.bootToken;

        if (this.mode === 'sky') {
            await loadCatalog();
            if (this.bootToken !== bootToken || !this.sys.isActive()) return;
            this.level = getLevel(this.levelId) ?? null;
        }
        if (this.mode === 'daily') {
            this.daily = generateDaily();
            this.bestScore =
                getProgress().daily.date === this.daily.date ? getProgress().daily.best : 0;
        }

        this.overlay = undefined;
        this.dropping = false;
        this.pauseTap = false;
        clearAdPauseReasons();
        this.tower = this.makeTower();
        this.layout = computeLayout(this.scale.width, this.scale.height);
        this.metrics = defaultMetrics(this.scale.width, this.scale.height);
        this.worldG = this.add.graphics().setDepth(0);
        this.sparks = new SparkPool(this);
        this.setupCameras();
        this.buildHud();
        this.bindInput();
        onRewardedState(this.handleRewarded);
        this.scale.on('resize', this.onResize, this);
        this.events.once('shutdown', () => {
            this.scale.off('resize', this.onResize, this);
            onRewardedState(null);
            this.sparks.destroy();
            this.overlay = undefined;
        });
        // Re-layout after fitGame may have resized the canvas a tick later.
        this.time.delayedCall(0, () => this.onResize());
        this.time.delayedCall(50, () => this.onResize());
        this.redraw();
    }

    private setupCameras(): void {
        this.cameras.main.setScroll(0, 0);
        if (this.uiCamera) {
            this.cameras.remove(this.uiCamera);
        }
        this.uiCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
        this.uiCamera.setScroll(0, 0);
        this.uiCamera.transparent = true;
        // World stays on the main camera; HUD only on the UI camera.
        this.uiCamera.ignore([this.worldG, this.sparks.graphics()]);
    }

    /** True only while a live pause / end overlay is mounted. */
    private hasOverlay(): boolean {
        return !!this.overlay?.active;
    }

    private makeTower(): TowerGame {
        if (this.mode === 'sky' && this.level) {
            return new TowerGame({
                bestScore: 0,
                originalSize: this.level.modifiers?.startSize,
                modifiers: this.level.modifiers,
            });
        }
        if (this.mode === 'daily' && this.daily) {
            return new TowerGame({
                bestScore: this.bestScore,
                originalSize: this.daily.startSize,
                wind: this.daily.wind,
                speedMult: this.daily.speedMult,
            });
        }
        return new TowerGame({ bestScore: this.bestScore });
    }

    private onResize = (): void => {
        this.layout = computeLayout(this.scale.width, this.scale.height);
        this.metrics = defaultMetrics(this.scale.width, this.scale.height);
        this.metrics.originY = this.scale.height * 0.62 + this.cameraY * this.metrics.layerH;
        this.cameras.main.setSize(this.scale.width, this.scale.height);
        this.uiCamera?.setSize(this.scale.width, this.scale.height);
        this.layoutHud();
        this.redraw();
    };

    private trackHud(obj: Phaser.GameObjects.GameObject): void {
        this.hudLayer.push(obj);
        this.cameras.main.ignore(obj);
    }

    private buildHud(): void {
        this.hudLayer = [];
        // Font sizes in game pixels (scale already includes DPR — don't multiply again).
        const scoreSize = Math.round(Math.min(56, this.layout.height * 0.08));
        this.uiScore = makeLabel(this, 0, 0, '0', scoreSize, '#f2e8d5', 'bold')
            .setOrigin(0.5, 0)
            .setScrollFactor(0)
            .setDepth(1000)
            .setShadow(0, 3, '#000000', 6, true, true);
        this.uiBest = makeLabel(this, 0, 0, '', Math.round(scoreSize * 0.38), '#9eb6d4')
            .setOrigin(0.5, 0)
            .setScrollFactor(0)
            .setDepth(1000);
        this.uiCombo = makeLabel(this, 0, 0, '', Math.round(scoreSize * 0.42), '#b8ecff')
            .setOrigin(0.5, 0)
            .setScrollFactor(0)
            .setDepth(1000)
            .setAlpha(0);
        this.uiStage = makeLabel(this, 0, 0, '', Math.round(scoreSize * 0.32), '#d4c4a8')
            .setOrigin(0.5, 0)
            .setScrollFactor(0)
            .setDepth(1000);

        const br = Math.round(Math.min(44, this.layout.width * 0.09));
        this.pauseHit = this.add
            .circle(0, 0, br / 2, 0x0a1220, 0.45)
            .setStrokeStyle(0, 0x000000, 0)
            .setInteractive({ useHandCursor: true });
        this.pauseLabel = makeLabel(this, 0, 0, '❚❚', Math.round(br * 0.38), '#f2e8d5', 'bold');
        this.pauseBtn = this.add.container(0, 0, [this.pauseHit, this.pauseLabel]).setDepth(1000).setScrollFactor(0);
        this.pauseHit.on('pointerdown', () => {
            this.pauseTap = true;
        });
        this.pauseHit.on('pointerup', () => {
            this.pauseTap = true;
            if (!this.gameOver && !this.levelWon && !this.hasOverlay()) this.showPause();
            this.time.delayedCall(0, () => {
                this.pauseTap = false;
            });
        });
        this.pauseHit.on('pointerupoutside', () => {
            this.pauseTap = false;
        });
        this.pauseHit.on('pointerout', () => {
            // Don't leave drop input permanently blocked if the press slides off.
            this.time.delayedCall(0, () => {
                if (!this.input.activePointer.isDown) this.pauseTap = false;
            });
        });

        for (const obj of [this.uiScore, this.uiBest, this.uiCombo, this.uiStage, this.pauseBtn]) {
            this.trackHud(obj);
        }
        this.layoutHud();
        this.refreshHud();
    }

    private layoutHud(): void {
        if (!this.uiScore?.active) return;
        const L = this.layout;
        const padX = Math.max(16, Math.round(L.width * 0.04));
        const padY = Math.max(12, Math.round(L.height * 0.03)) + L.safeTop;
        const cx = L.width / 2;
        const scoreSize = Math.round(Math.min(56, L.height * 0.08));

        this.uiScore.setPosition(cx, padY);
        this.uiScore.setFontSize(scoreSize);
        this.uiBest.setPosition(cx, padY + scoreSize + 4);
        this.uiBest.setFontSize(Math.round(scoreSize * 0.38));
        this.uiCombo.setPosition(cx, padY + scoreSize + Math.round(scoreSize * 0.45));
        this.uiCombo.setFontSize(Math.round(scoreSize * 0.42));
        this.uiStage.setPosition(cx, padY + scoreSize + Math.round(scoreSize * 0.85));
        this.uiStage.setFontSize(Math.round(scoreSize * 0.32));

        const br = Math.round(Math.min(44, L.width * 0.09));
        if ('setRadius' in this.pauseHit) {
            (this.pauseHit as Phaser.GameObjects.Arc).setRadius(br / 2);
        }
        this.pauseLabel.setFontSize(Math.round(br * 0.38));
        this.pauseBtn.setPosition(L.width - padX - br / 2 - L.safeRight, padY + br / 2);
    }

    private refreshHud(): void {
        if (!this.tower || !this.uiScore) return;
        this.uiScore.setText(String(this.tower.state.score));
        if (this.mode === 'sky' && this.level) {
            const g = this.level.goal;
            const cur =
                g.type === 'height'
                    ? this.tower.state.height
                    : g.type === 'perfects'
                      ? this.tower.state.perfects
                      : g.type === 'score'
                        ? this.tower.state.score
                        : this.tower.state.combo;
            this.uiBest.setText(`${g.type} ${cur}/${g.target}`);
        } else if (this.mode === 'daily' && this.daily) {
            this.uiBest.setText(`${this.daily.label} · Best ${this.tower.state.bestScore}`);
        } else {
            this.uiBest.setText(`Best ${this.tower.state.bestScore}`);
        }
        if (this.tower.state.combo >= 2) {
            this.uiCombo.setText(`Perfect ×${this.tower.state.combo}`);
            this.uiCombo.setAlpha(1);
        } else {
            this.uiCombo.setAlpha(0);
        }
        if (this.sky) this.uiStage.setText(stageName(this.sky.stage, this.themeId));
    }

    private snap() {
        return {
            height: this.tower.state.height,
            perfects: this.tower.state.perfects,
            score: this.tower.state.score,
            combo: this.tower.state.combo,
            alive: this.tower.state.alive,
        };
    }

    private bindInput(): void {
        this.input.on('pointerdown', this.onDrop, this);
        this.input.keyboard?.on('keydown-SPACE', this.onDrop, this);
        this.events.once('shutdown', () => {
            this.input.off('pointerdown', this.onDrop, this);
            this.input.keyboard?.off('keydown-SPACE', this.onDrop, this);
        });
    }

    private onDrop = (): void => {
        if (this.pauseTap) return;
        if (this.gameOver || this.levelWon || this.dropping || this.hasOverlay() || !this.tower) return;
        void resumeAudio();
        this.dropping = true;
        try {
            const prevBest = this.tower.state.bestScore;
            const event = this.tower.drop();

            if (event.outcome.kind === 'miss') {
                playMiss();
                maybeVibrate(30);
                this.cameras.main.shake(90, 0.004);
                this.showGameOver();
                this.redraw();
                return;
            }

            playDrop();
            if (event.cut) {
                playCut();
                this.spawnCut(event.cut, this.tower.state.height - 1);
            }
        this.squash = 0.82;
        // Keep the active slab near ~40% from the top as the tower grows.
        this.targetCameraY = Math.max(0, this.tower.state.height * BLOCK_HEIGHT - 0.15);

            if (event.outcome.slice.perfect) {
                playPerfect(event.outcome.combo);
                this.ringPulse = 1;
                const top = this.tower.top();
                const pt = project(top.x, top.z, this.tower.state.height * BLOCK_HEIGHT, this.metrics);
                this.sparks.burst(pt.x, pt.y, this.tower.state.height, 16, this.skinId);
            }

            const h = this.tower.state.height;
            if (this.mode === 'endless' && h > 0 && h % 25 === 0 && h !== this.lastMilestone) {
                this.lastMilestone = h;
                playMilestone();
                showToast(this, this.layout, `${h} high!`, '#f0c85a');
            }

            if (
                this.mode === 'endless' &&
                this.tower.state.score > prevBest &&
                this.tower.state.score > this.bestScore &&
                !this.announcedBest
            ) {
                this.announcedBest = true;
                playNewBest();
                showToast(this, this.layout, 'New best!', '#a8e07a');
            }

            if (this.mode === 'endless') setBestEndless(this.tower.state.bestScore);
            if (this.mode === 'daily') this.persistDaily();

            this.refreshHud();
            this.redraw();

            if (this.mode === 'sky' && this.level && goalMet(this.level, this.snap())) {
                this.showLevelComplete();
            }
        } finally {
            this.dropping = false;
        }
    };

    private persistDaily(): void {
        if (!this.daily) return;
        const prev = getProgress().daily;
        const streakInfo = nextStreak(prev, this.daily.date, true);
        recordDailyScore(this.daily.date, this.tower.state.score, streakInfo.streak);
        this.tower.state.bestScore = Math.max(this.tower.state.bestScore, getProgress().daily.best);
    }

    private spawnCut(cut: CutPiece, layer: number): void {
        this.falling.push({ rect: cut.rect, layer, age: 0, spin: 0, vy: 0 });
    }

    update(_t: number, dtMs: number): void {
        if (!this.tower) return;
        const dt = Math.min(0.05, dtMs / 1000);
        this.timeSec += dt;
        if (!this.gameOver && !this.levelWon && !this.hasOverlay()) {
            const wasAlive = this.tower.state.alive;
            this.tower.tick(dt);
            if (wasAlive && !this.tower.state.alive && this.tower.timedOut()) {
                playMiss();
                this.showGameOver();
            }
        }

        this.cameraY += (this.targetCameraY - this.cameraY) * Math.min(1, dt * 6);
        this.metrics.originY = this.scale.height * 0.62 + this.cameraY * this.metrics.layerH;

        if (this.squash < 1) this.squash = Math.min(1, this.squash + dt * 4);
        if (this.ringPulse > 0) this.ringPulse = Math.max(0, this.ringPulse - dt * 2.2);

        for (const piece of this.falling) {
            piece.age += dt;
            piece.vy += 18 * dt;
            piece.spin += dt * 2.4;
        }
        this.falling = this.falling.filter((p) => p.age < 0.85);
        this.sparks.update(dt);
        this.redraw();
    }

    private redraw(): void {
        if (!this.worldG || !this.tower) return;
        const w = this.scale.width;
        const h = this.scale.height;
        this.worldG.clear();
        this.sky = drawSkyBackdrop(this.worldG, w, h, this.tower.state.height, this.timeSec, this.themeId);
        this.cameras.main.setBackgroundColor(this.sky.top);

        // Theme label fades after ~2s.
        const age = (performance.now() - this.stageShownAt) / 1000;
        this.stageFade = age < 2 ? 1 : Math.max(0, 1 - (age - 2) / 0.6);
        if (this.uiStage) {
            this.uiStage.setText(stageName(this.sky.stage, this.themeId));
            this.uiStage.setAlpha(this.stageFade);
        }

        const fade = Math.max(0, 1 - this.tower.state.height / 55);
        drawFloatingIsland(
            this.worldG,
            this.metrics.originX,
            this.metrics.originY,
            this.metrics.tileW,
            this.metrics.tileH,
            this.themeId,
            this.timeSec,
            fade,
        );

        const blocks = this.tower.state.blocks;
        const visibleFrom = Math.max(0, blocks.length - 48);
        // Draw low → high so higher slabs always cover lower ones.
        for (let i = visibleFrom; i < blocks.length; i++) {
            const rect = blocks[i]!;
            const isTop = i === blocks.length - 1;
            if (isTop && this.squash < 1) {
                drawBlock(
                    this.worldG,
                    { ...rect, sizeX: rect.sizeX * (2 - this.squash), sizeZ: rect.sizeZ * this.squash },
                    i,
                    this.metrics,
                    1,
                    undefined,
                    this.skinId,
                    this.timeSec * 3,
                );
            } else {
                drawBlock(this.worldG, rect, i, this.metrics, 1, undefined, this.skinId, this.timeSec * 3);
            }
        }

        if (!this.gameOver && !this.levelWon && this.tower.state.alive) {
            const moveLayer = this.tower.movingLayer();
            const moving = this.tower.movingBlock();
            // Soft contact shadow on the top slab sells the height above the tower.
            const top = this.tower.top();
            const shadow = projectShadow(moving, top, this.tower.state.height, this.metrics);
            this.worldG.fillStyle(0x000000, 0.28);
            this.worldG.fillEllipse(shadow.x, shadow.y, shadow.w, shadow.h);
            drawBlock(
                this.worldG,
                moving,
                moveLayer,
                this.metrics,
                1,
                undefined,
                this.skinId,
                this.timeSec * 3,
            );
        }

        // Falling scraps after the tower so they pass in front while dropping.
        for (const piece of this.falling) {
            const alpha = Math.max(0, 1 - piece.age / 0.85);
            const fallY = piece.vy * piece.age * this.metrics.layerH * 0.35;
            drawCutPiece(this.worldG, piece.rect, piece.layer, this.metrics, alpha, fallY, piece.spin, this.skinId);
        }

        if (this.ringPulse > 0) {
            const top = this.tower.top();
            const layer = this.tower.state.height;
            const m = this.metrics;
            const r = m.tileW * (0.35 + (1 - this.ringPulse) * 0.9);
            this.worldG.lineStyle(u(this.layout, 3), 0xb8ecff, this.ringPulse * 0.85);
            this.worldG.strokeCircle(
                m.originX,
                layerTopScreenY(layer, m) - m.tileH * top.sizeX * 0.15,
                r,
            );
        }
    }

    private showLevelComplete(): void {
        if (!this.level || this.levelWon) return;
        this.levelWon = true;
        const stars = evaluateStars(this.level, this.snap());
        setLevelStars(this.level.id, stars);
        this.shardsEarned = 5 + stars * 3;
        addShards(this.shardsEarned);
        showInterstitial('level_complete');

        this.clearOverlay();
        const L = this.layout;
        const c = this.add.container(0, 0).setDepth(200);
        const dim = this.add.rectangle(L.width / 2, L.height / 2, L.width, L.height, 0x05060f, 0.55);
        const title = makeLabel(this, L.width / 2, L.height * 0.28, 'Level Clear', u(L, 34), '#f2e8d5', 'bold');
        const starLabel = makeLabel(
            this,
            L.width / 2,
            L.height * 0.4,
            '★'.repeat(stars) + '☆'.repeat(3 - stars),
            u(L, 28),
            '#f0c85a',
        );
        const shards = makeLabel(this, L.width / 2, L.height * 0.48, `+${this.shardsEarned} coins`, u(L, 16), '#f0c85a');
        const nextId = this.level.id + 1;
        const kids: Phaser.GameObjects.GameObject[] = [dim, title, starLabel, shards];
        if (nextId <= 60) {
            kids.push(
                makeButton(this, L, L.width / 2, L.height * 0.62, 'Next', () => {
                    if (!this.overlayInputReady) return;
                    playUi();
                    this.clearOverlay();
                    goTo(this, 'Play', { mode: 'sky', levelId: nextId });
                }),
            );
        }
        kids.push(
            makeButton(this, L, L.width / 2, L.height * 0.74, 'Levels', () => {
                if (!this.overlayInputReady) return;
                playUi();
                this.clearOverlay();
                goTo(this, 'LevelSelect');
            }),
        );
        kids.push(
            makeButton(this, L, L.width / 2, L.height * 0.86, 'Home', () => {
                if (!this.overlayInputReady) return;
                playUi();
                this.clearOverlay();
                goTo(this, 'Home');
            }),
        );
        c.add(kids);
        this.mountOverlay(c, true);
        playMilestone();
    }

    private canOfferContinue(): boolean {
        return (
            !this.continueUsed &&
            !this.levelWon &&
            (this.mode === 'endless' || this.mode === 'sky') &&
            isRewardedSupported()
        );
    }

    private showGameOver(): void {
        this.gameOver = true;
        if (this.mode === 'endless') setBestEndless(this.tower.state.bestScore);
        if (this.mode === 'daily') this.persistDaily();
        this.shardsEarned = shardsForRun(this.tower.state.height, this.tower.state.perfects);
        // If continue is offered, defer interstitial until Restart/Home so a rewarded
        // watch on this same game-over never chains into an interstitial.
        if (this.canOfferContinue()) {
            this.pendingGameOverInterstitial = true;
        } else {
            this.pendingGameOverInterstitial = false;
            showInterstitial('game_over');
        }
        this.setHudVisible(false);
        this.renderGameOverOverlay();
    }

    /** Fire a deferred game-over interstitial once when leaving without a rewarded continue. */
    private flushPendingInterstitial(): void {
        if (!this.pendingGameOverInterstitial) return;
        this.pendingGameOverInterstitial = false;
        showInterstitial('game_over');
    }

    private setHudVisible(visible: boolean): void {
        for (const obj of this.hudLayer) {
            if (obj && 'setVisible' in obj) (obj as Phaser.GameObjects.Components.Visible).setVisible(visible);
        }
    }

    private renderGameOverOverlay(): void {
        this.clearOverlay();
        const L = this.layout;
        const offerContinue = this.canOfferContinue();
        const c = this.add.container(0, 0).setDepth(200);

        const dim = this.add.rectangle(L.width / 2, L.height / 2, L.width, L.height, 0x05060f, 0.72);
        const panelW = Math.min(L.width * 0.86, u(L, 360));
        const panelH = Math.min(L.height * 0.72, u(L, offerContinue ? 420 : 340));
        const panelY = L.height * 0.48;
        const panel = this.add
            .rectangle(L.width / 2, panelY, panelW, panelH, 0x0c1528, 0.92)
            .setStrokeStyle(Math.max(1, u(L, 2)), 0x3a4a60, 0.85);

        const top = panelY - panelH * 0.5;
        const title = makeLabel(
            this,
            L.width / 2,
            top + u(L, 36),
            'Tower Fell',
            u(L, 32),
            '#f2e8d5',
            'bold',
        );
        const score = makeLabel(
            this,
            L.width / 2,
            top + u(L, 78),
            `Score ${this.tower.state.score}`,
            u(L, 22),
            '#b8ecff',
        );
        const best = makeLabel(
            this,
            L.width / 2,
            top + u(L, 108),
            `Best ${this.tower.state.bestScore}`,
            u(L, 15),
            '#9eb6d4',
        );
        const shards = makeLabel(
            this,
            L.width / 2,
            top + u(L, 136),
            `+${this.shardsEarned} coins`,
            u(L, 14),
            '#f0c85a',
        );
        const kids: Phaser.GameObjects.GameObject[] = [dim, panel, title, score, best, shards];

        let btnY = top + u(L, offerContinue ? 190 : 200);
        const btnGap = u(L, 58);

        if (offerContinue) {
            kids.push(
                makeButton(
                    this,
                    L,
                    L.width / 2,
                    btnY,
                    '▶ Watch ad to continue',
                    () => {
                        if (!this.overlayInputReady || this.awaitingReward) return;
                        this.requestContinue();
                    },
                    { accent: true },
                ),
            );
            btnY += btnGap;
        }

        kids.push(
            makeButton(this, L, L.width / 2, btnY, 'Tap to Restart', () => {
                if (!this.overlayInputReady || this.awaitingReward) return;
                this.restartFast();
            }),
        );
        btnY += btnGap;
        kids.push(
            makeButton(this, L, L.width / 2, btnY, 'Home', () => {
                if (!this.overlayInputReady || this.awaitingReward) return;
                playUi();
                this.flushPendingInterstitial();
                this.commitRunRewards();
                this.clearOverlay();
                this.setHudVisible(true);
                goTo(this, 'Home');
            }),
        );

        c.add(kids);
        dim.setInteractive();
        dim.on('pointerup', () => {
            if (!this.overlayInputReady || this.awaitingReward) return;
            // Background tap = restart (same as before), after deferred interstitial.
            this.restartFast();
        });
        this.mountOverlay(c, true);
    }

    private requestContinue(): void {
        if (this.continueUsed || this.awaitingReward || !isRewardedSupported()) return;
        playUi();
        this.awaitingReward = true;
        this.rewardGranted = false;
        // Watching a rewarded ad on this game-over — never follow it with an interstitial.
        this.pendingGameOverInterstitial = false;
        showRewarded('continue');
        // Localhost / mock hosts often never emit REWARDED_STATE_CHANGED.
        this.time.delayedCall(1800, () => {
            if (!this.awaitingReward) return;
            this.awaitingReward = false;
            if (!this.rewardGranted) this.renderGameOverOverlay();
        });
    }

    private handleRewarded = (state: string): void => {
        if (!this.awaitingReward) return;
        if (state === 'rewarded') {
            this.rewardGranted = true;
            this.applyContinue();
            return;
        }
        if (state === 'closed' || state === 'failed') {
            this.awaitingReward = false;
            // Closed without reward, or failed → stay on normal game over (no continue granted).
            if (!this.rewardGranted) this.renderGameOverOverlay();
        }
    };

    private applyContinue(): void {
        this.awaitingReward = false;
        this.continueUsed = true;
        this.rewardGranted = true;
        this.pendingGameOverInterstitial = false;
        this.tower.continueAfterMiss();
        this.gameOver = false;
        this.clearOverlay();
        this.setHudVisible(true);
        this.refreshHud();
        this.redraw();
        showToast(this, this.layout, 'Continued!', '#a8e07a');
    }

    private showPause(): void {
        if (this.hasOverlay()) return;
        playUi();
        const L = this.layout;
        const c = this.add.container(0, 0).setDepth(200);
        const dim = this.add.rectangle(L.width / 2, L.height / 2, L.width, L.height, 0x05060f, 0.5);
        const title = makeLabel(this, L.width / 2, L.height * 0.36, 'Paused', u(L, 32), '#f2e8d5', 'bold');
        const resume = makeButton(this, L, L.width / 2, L.height * 0.52, 'Resume', () => {
            playUi();
            this.clearOverlay();
        });
        const home = makeButton(this, L, L.width / 2, L.height * 0.64, 'Home', () => {
            playUi();
            this.clearOverlay();
            goTo(this, 'Home');
        });
        c.add([dim, title, resume, home]);
        this.mountOverlay(c, false);
    }

    private mountOverlay(c: Phaser.GameObjects.Container, deferInput: boolean): void {
        c.setDepth(2000);
        this.cameras.main.ignore(c);
        this.overlay = c;
        this.overlayInputReady = !deferInput;
        if (deferInput) this.armOverlayInput(c);
    }

    /**
     * Miss / clear fire on pointerdown; the same gesture's pointerup must not
     * instantly hit Restart / Next on the brand-new overlay.
     */
    private armOverlayInput(c: Phaser.GameObjects.Container): void {
        this.overlayInputReady = false;
        const tryArm = (): void => {
            if (this.overlay !== c) return;
            if (this.input.activePointer.isDown) {
                this.time.delayedCall(40, tryArm);
                return;
            }
            this.time.delayedCall(120, () => {
                if (this.overlay === c) this.overlayInputReady = true;
            });
        };
        this.time.delayedCall(0, tryArm);
    }

    private clearOverlay(): void {
        const prev = this.overlay;
        this.overlay = undefined;
        this.overlayInputReady = false;
        if (prev?.active) prev.destroy(true);
    }

    private commitRunRewards(): void {
        if (this.shardsEarned > 0) {
            addShards(this.shardsEarned);
            this.shardsEarned = 0;
        }
    }

    private restartFast(): void {
        const t0 = performance.now();
        playUi();
        if (this.gameOver) {
            this.flushPendingInterstitial();
            this.commitRunRewards();
        }
        this.clearOverlay();
        this.setHudVisible(true);
        const p = getProgress();
        this.skinId = p.equippedSkin;
        this.themeId = p.equippedTheme;
        this.tower = this.makeTower();
        this.falling = [];
        this.gameOver = false;
        this.levelWon = false;
        this.dropping = false;
        this.cameraY = 0;
        this.targetCameraY = 0;
        this.squash = 1;
        this.ringPulse = 0;
        this.startedAt = performance.now();
        this.lastMilestone = 0;
        this.announcedBest = false;
        this.continueUsed = false;
        this.awaitingReward = false;
        this.rewardGranted = false;
        this.pendingGameOverInterstitial = false;
        this.shardsEarned = 0;
        this.refreshHud();
        this.redraw();
        if (performance.now() - t0 > 300) console.warn('[play] restart slow');
    }

    onRewardedAdState(state: string): void {
        this.handleRewarded(state);
    }

    mockRewardedContinue(): void {
        this.awaitingReward = true;
        this.handleRewarded('rewarded');
        this.handleRewarded('closed');
    }

    getTower(): TowerGame {
        return this.tower;
    }

    getStartedAt(): number {
        return this.startedAt;
    }

    /** E2E: perfect-centre drops with HUD/camera updates. */
    botPerfectDrops(count: number): number {
        if (!this.tower) return 0;
        for (let i = 0; i < count; i++) {
            if (!this.tower.state.alive || this.gameOver || this.levelWon) break;
            this.tower.state.sliderPos = 0;
            const event = this.tower.drop();
            if (event.outcome.kind !== 'placed') break;
            this.targetCameraY = this.tower.state.height * BLOCK_HEIGHT;
            this.cameraY = this.targetCameraY;
            this.metrics.originY = this.scale.height * 0.62 + this.cameraY * this.metrics.layerH;
            if (this.mode === 'sky' && this.level && goalMet(this.level, this.snap())) {
                this.showLevelComplete();
                break;
            }
        }
        this.refreshHud();
        this.redraw();
        return this.tower.state.score;
    }

    /** E2E: deliberate miss → game-over overlay. */
    forceMissForTests(): void {
        if (!this.tower || this.gameOver) return;
        this.tower.state.sliderPos = 5;
        const event = this.tower.drop();
        if (event.outcome.kind === 'miss') this.showGameOver();
        this.redraw();
    }

    /** E2E: instant restart timing probe. */
    restartFastForTests(): number {
        const t0 = performance.now();
        this.restartFast();
        return performance.now() - t0;
    }
}
