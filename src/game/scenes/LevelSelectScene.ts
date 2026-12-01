import { Scene } from 'phaser';
import { playUi, resumeAudio } from '../audio';
import { fillVerticalWash } from '../draw';
import { computeLayout, u, type Layout } from '../layout';
import { getCatalogSync, loadCatalog } from '../levels';
import { getProgress } from '../progress';
import { fadeIn, goTo } from '../nav';
import { makeButton, makeLabel } from '../ui';

export class LevelSelectScene extends Scene {
    private page = 0;

    constructor() {
        super('LevelSelect');
    }

    create(): void {
        fadeIn(this);
        void loadCatalog().then(() => this.draw());
        this.draw();
        this.scale.on('resize', this.draw, this);
        this.events.once('shutdown', () => this.scale.off('resize', this.draw, this));
    }

    private gridConfig(L: Layout): { cols: number; rows: number; cellW: number; cellH: number; gapX: number; gapY: number } {
        const padX = Math.max(u(L, 16), L.safeLeft + u(L, 12));
        const contentW = Math.max(160, L.width - padX * 2);
        const footerH = u(L, 120) + L.safeBottom;
        const headerH = L.safeTop + u(L, 72);
        const contentH = Math.max(160, L.height - headerH - footerH);

        // Prefer 3 cols on phones, 4 on tablets, 5–6 on wide desktop.
        const cssW = L.cssW;
        let cols = 3;
        if (cssW >= 1100) cols = 6;
        else if (cssW >= 900) cols = 5;
        else if (cssW >= 700) cols = 4;
        else if (cssW < 360) cols = 2;

        const gapX = u(L, 10);
        const gapY = u(L, 12);
        let cellW = Math.floor((contentW - (cols - 1) * gapX) / cols);
        cellW = Math.max(u(L, 64), Math.min(u(L, 110), cellW));
        let cellH = Math.round(cellW * 0.78);

        let rows = Math.max(2, Math.floor((contentH + gapY) / (cellH + gapY)));
        // Keep pages manageable.
        rows = Math.min(rows, 5);
        while (rows > 2 && rows * cellH + (rows - 1) * gapY > contentH) {
            cellH = Math.max(u(L, 52), cellH - 2);
            if (rows * cellH + (rows - 1) * gapY > contentH) rows -= 1;
        }

        return { cols, rows, cellW, cellH, gapX, gapY };
    }

    private draw = (): void => {
        this.children.removeAll(true);
        const L = computeLayout(this.scale.width, this.scale.height);
        const g = this.add.graphics();
        fillVerticalWash(g, L.width, L.height, 0x1a2740, 0x3d2a4a);

        makeLabel(this, L.width / 2, L.safeTop + u(L, 40), 'Sky Levels', u(L, 30), '#f2e8d5', 'bold');

        const levels = getCatalogSync();
        const progress = getProgress();
        const grid = this.gridConfig(L);
        const perPage = grid.cols * grid.rows;
        const totalPages = Math.max(1, Math.ceil(60 / perPage));
        this.page = Math.min(this.page, totalPages - 1);
        const start = this.page * perPage;

        const gridW = grid.cols * grid.cellW + (grid.cols - 1) * grid.gapX;
        const gridH = grid.rows * grid.cellH + (grid.rows - 1) * grid.gapY;
        const originX = (L.width - gridW) / 2;
        const originY = L.safeTop + u(L, 72);

        for (let i = 0; i < perPage; i++) {
            const id = start + i + 1;
            if (id > 60) break;
            const col = i % grid.cols;
            const row = Math.floor(i / grid.cols);
            const x = originX + col * (grid.cellW + grid.gapX) + grid.cellW / 2;
            const y = originY + row * (grid.cellH + grid.gapY) + grid.cellH / 2;
            const unlocked = id <= progress.unlockedLevel;
            const stars = progress.levelStars[String(id)] ?? 0;
            const level = levels.find((l) => l.id === id);
            const bg = this.add
                .rectangle(x, y, grid.cellW, grid.cellH, unlocked ? 0x2a4060 : 0x1a2436, 0.95)
                .setStrokeStyle(Math.max(1, u(L, 2)), unlocked ? 0x6ec8ff : 0x3a4a60, 0.7);
            makeLabel(
                this,
                x,
                y - grid.cellH * 0.18,
                unlocked ? String(id) : '🔒',
                Math.max(14, Math.min(u(L, 20), Math.round(grid.cellH * 0.28))),
                '#f2e8d5',
                'bold',
            );
            makeLabel(
                this,
                x,
                y + grid.cellH * 0.22,
                unlocked ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : level?.name?.slice(0, 8) ?? '',
                Math.max(10, Math.min(u(L, 12), Math.round(grid.cellH * 0.16))),
                '#f0c85a',
            );
            if (unlocked) {
                bg.setInteractive({ useHandCursor: true });
                bg.on('pointerup', () => {
                    void resumeAudio();
                    playUi();
                    goTo(this, 'Play', { mode: 'sky', levelId: id });
                });
            }
        }

        const navY = Math.min(originY + gridH + u(L, 48), L.height - L.safeBottom - u(L, 36));
        makeButton(this, L, L.width / 2, navY, 'Home', () => {
            playUi();
            goTo(this, 'Home');
        });
        if (this.page > 0) {
            makeButton(this, L, L.width * 0.22, Math.min(navY + u(L, 56), L.height - L.safeBottom - u(L, 28)), 'Prev', () => {
                playUi();
                this.page -= 1;
                this.draw();
            });
        }
        if (this.page < totalPages - 1) {
            makeButton(this, L, L.width * 0.78, Math.min(navY + u(L, 56), L.height - L.safeBottom - u(L, 28)), 'Next', () => {
                playUi();
                this.page += 1;
                this.draw();
            });
        }
    };
}
