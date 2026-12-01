import { Scene } from 'phaser';
import { announceReady } from '../bridge';
import { computeLayout, u } from '../layout';
import { loadCatalog } from '../levels';
import { loadSettings } from '../settings';
import { makeLabel } from '../ui';

async function waitForFonts(): Promise<void> {
    try {
        const fonts = document.fonts;
        if (!fonts?.ready) return;
        await Promise.race([
            fonts.ready,
            new Promise<void>((resolve) => window.setTimeout(resolve, 800)),
        ]);
    } catch {
        /* Font loading must never block Boot. */
    }
}

export class Boot extends Scene {
    constructor() {
        super('Boot');
    }

    create(): void {
        this.cameras.main.setBackgroundColor('#1a2740');
        loadSettings();
        announceReady();

        const L = computeLayout(this.scale.width, this.scale.height);
        makeLabel(this, L.width / 2, L.height / 2 - u(L, 12), 'Stackrise', u(L, 36), '#f2e8d5', 'bold');
        makeLabel(this, L.width / 2, L.height / 2 + u(L, 28), 'Sky Tower', u(L, 18), '#9eb6d4');

        void Promise.all([
            waitForFonts(),
            Promise.race([
                loadCatalog(),
                new Promise<void>((resolve) => window.setTimeout(resolve, 2000)),
            ]),
        ]).finally(() => {
            if (this.scene.isActive()) this.scene.start('Home');
        });
    }
}
