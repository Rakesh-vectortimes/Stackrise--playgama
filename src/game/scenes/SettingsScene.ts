import { Scene } from 'phaser';
import { playUi } from '../audio';
import { fillVerticalWash } from '../draw';
import { computeLayout, u } from '../layout';
import { persistSettings, resetProgress } from '../progress';
import { getSettings, loadSettings, saveSettings } from '../settings';
import { fadeIn, goTo } from '../nav';
import { makeButton, makeLabel } from '../ui';

export class SettingsScene extends Scene {
    private confirmReset = false;

    constructor() {
        super('Settings');
    }

    create(): void {
        loadSettings();
        this.confirmReset = false;
        fadeIn(this);
        this.draw();
        this.scale.on('resize', this.draw, this);
        this.events.once('shutdown', () => this.scale.off('resize', this.draw, this));
    }

    private draw = (): void => {
        this.children.removeAll(true);
        const L = computeLayout(this.scale.width, this.scale.height);
        const g = this.add.graphics();
        fillVerticalWash(g, L.width, L.height, 0x1a2740, 0x3d2a4a);

        const s = getSettings();
        let y = L.safeTop + u(L, 44);
        makeLabel(this, L.width / 2, y, 'Settings', u(L, 32), '#f2e8d5', 'bold');
        y += u(L, 52);

        const btnH = Math.max(u(L, 44), Math.min(u(L, 52), Math.round(L.height * 0.06)));
        const gap = Math.max(u(L, 12), Math.round(L.height * 0.025));
        const step = btnH + gap;

        this.toggle(L.width / 2, y, `Sound ${s.sfx ? 'On' : 'Off'}`, () => {
            playUi();
            saveSettings({ sfx: !getSettings().sfx });
            persistSettings();
            this.draw();
        });
        y += step;
        this.toggle(L.width / 2, y, `Music ${s.music ? 'On' : 'Off'}`, () => {
            playUi();
            saveSettings({ music: !getSettings().music });
            persistSettings();
            this.draw();
        });
        y += step;
        this.toggle(L.width / 2, y, `Haptics ${s.hapticsFree ? 'Off' : 'On'}`, () => {
            playUi();
            saveSettings({ hapticsFree: !getSettings().hapticsFree });
            persistSettings();
            this.draw();
        });
        y += step + u(L, 8);

        if (!this.confirmReset) {
            makeButton(this, L, L.width / 2, y, 'Reset progress', () => {
                playUi();
                this.confirmReset = true;
                this.draw();
            });
            y += step;
        } else {
            makeLabel(this, L.width / 2, y - u(L, 8), 'Erase all progress?', u(L, 14), '#f08a5a');
            y += u(L, 20);
            makeButton(this, L, L.width / 2, y, 'Confirm reset', () => {
                playUi();
                resetProgress();
                this.confirmReset = false;
                this.draw();
            });
            y += step;
        }

        const backY = Math.min(L.height - L.safeBottom - u(L, 36), Math.max(y + u(L, 12), L.height - L.safeBottom - u(L, 36)));
        makeButton(this, L, L.width / 2, backY, 'Back', () => {
            playUi();
            goTo(this, 'Home');
        });
    };

    private toggle(x: number, y: number, label: string, onClick: () => void): void {
        const L = computeLayout(this.scale.width, this.scale.height);
        makeButton(this, L, x, y, label, onClick);
    }
}
