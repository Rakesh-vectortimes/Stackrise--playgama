import { Scene } from 'phaser';
import { generateDaily } from '../../core/daily';
import { playUi, resumeAudio } from '../audio';
import { fillVerticalWash } from '../draw';
import { computeLayout, u } from '../layout';
import { loadCatalog } from '../levels';
import { getProgress } from '../progress';
import { loadSettings } from '../settings';
import { fadeIn, goTo } from '../nav';
import { makeButton, makeLabel } from '../ui';

export class HomeScene extends Scene {
    constructor() {
        super('Home');
    }

    create(): void {
        loadSettings();
        void loadCatalog();
        fadeIn(this);
        this.draw();
        this.scale.on('resize', this.draw, this);
        this.events.once('shutdown', () => this.scale.off('resize', this.draw, this));
    }

    private draw = (): void => {
        this.children.removeAll(true);
        const L = computeLayout(this.scale.width, this.scale.height);
        this.cameras.main.setBackgroundColor('#1a2740');
        const g = this.add.graphics();
        fillVerticalWash(g, L.width, L.height, 0x1a2740, 0xc4784a);

        const progress = getProgress();
        const daily = generateDaily();
        const dailyBest = progress.daily.date === daily.date ? progress.daily.best : 0;

        const footerH = u(L, 36) + L.safeBottom;
        const btnH = Math.max(u(L, 44), Math.min(u(L, 52), Math.round(L.height * 0.06)));
        const btnGap = Math.max(u(L, 10), Math.round(L.height * 0.018));
        const buttons = 5;
        const stackH = buttons * btnH + (buttons - 1) * btnGap;

        let y = L.safeTop + u(L, 36);
        makeLabel(this, L.width / 2, y, 'Stackrise', u(L, 40), '#f2e8d5', 'bold');
        y += u(L, 38);
        makeLabel(this, L.width / 2, y, 'Sky Tower', u(L, 18), '#9eb6d4');
        y += u(L, 28);
        makeLabel(
            this,
            L.width / 2,
            y,
            `Best ${progress.bestEndless} · ${progress.shards} coins`,
            u(L, 14),
            '#d4c4a8',
        );
        y += u(L, 32);

        const avail = L.height - y - footerH - u(L, 16);
        const startY =
            avail > stackH
                ? y + Math.min(u(L, 24), (avail - stackH) * 0.25) + btnH / 2
                : y + btnH / 2;
        const step = avail > stackH ? btnH + btnGap : Math.max(btnH + u(L, 6), avail / buttons);

        // Soft island sits behind the lower menu on taller screens only.
        if (L.portrait && L.cssH >= 640) {
            const iy = Math.min(L.height * 0.78, startY + stackH * 0.85);
            g.fillStyle(0x2d4a3e, 1);
            g.fillRoundedRect(L.width / 2 - u(L, 110), iy, u(L, 220), u(L, 36), u(L, 18));
            g.fillStyle(0x3d6b52, 1);
            g.fillRoundedRect(L.width / 2 - u(L, 90), iy - u(L, 8), u(L, 180), u(L, 24), u(L, 12));
        }

        const actions: { label: string; go: () => void }[] = [
            {
                label: 'Play Endless',
                go: () => {
                    void resumeAudio();
                    playUi();
                    goTo(this, 'Play', { mode: 'endless', bestScore: progress.bestEndless });
                },
            },
            {
                label: 'Sky Levels',
                go: () => {
                    playUi();
                    goTo(this, 'LevelSelect');
                },
            },
            {
                label: `Daily · ${daily.label}`,
                go: () => {
                    void resumeAudio();
                    playUi();
                    goTo(this, 'Play', { mode: 'daily', bestScore: dailyBest });
                },
            },
            {
                label: 'Collection',
                go: () => {
                    playUi();
                    goTo(this, 'Collection');
                },
            },
            {
                label: 'Settings',
                go: () => {
                    playUi();
                    goTo(this, 'Settings');
                },
            },
        ];

        actions.forEach((a, i) => {
            makeButton(this, L, L.width / 2, startY + i * step, a.label, a.go);
        });

        makeLabel(
            this,
            L.width / 2,
            L.height - footerH / 2 - u(L, 4),
            `Streak ${progress.daily.streak} · Today best ${dailyBest}`,
            u(L, 12),
            '#9eb6d4',
        );
    };
}
