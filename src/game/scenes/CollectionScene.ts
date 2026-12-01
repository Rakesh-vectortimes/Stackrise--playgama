import { Scene } from 'phaser';
import {
    RARITY_FRAME,
    RARITY_LABEL,
    SKINS,
    THEMES,
    type UnlockItem,
} from '../../core/collection';
import { playUi } from '../audio';
import { drawSkinStackPreview } from '../blocks';
import { computeLayout, u, type Layout } from '../layout';
import { fadeIn, goTo } from '../nav';
import { equipItem, getProgress, unlockItem } from '../progress';
import { drawSkyBackdrop, drawThemeCardArt } from '../sky';
import { makeButton, makeLabel, showToast } from '../ui';

function clamp(n: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, n));
}

type Tab = 'skins' | 'themes';

interface CardRec {
    item: UnlockItem;
    kind: 'skin' | 'theme';
    w: number;
    h: number;
    owned: boolean;
    canBuy: boolean;
    preview: Phaser.GameObjects.Graphics;
}

export class CollectionScene extends Scene {
    private tab: Tab = 'skins';
    private timeSec = 0;
    private detail?: UnlockItem;
    private detailKind: 'skin' | 'theme' = 'skin';
    private bgG!: Phaser.GameObjects.Graphics;
    private detailG!: Phaser.GameObjects.Graphics;
    private header!: Phaser.GameObjects.Container;
    private footer!: Phaser.GameObjects.Container;
    private content!: Phaser.GameObjects.Container;
    private overlay: Phaser.GameObjects.GameObject[] = [];
    private scrollY = 0;
    private maxScroll = 0;
    private viewTop = 0;
    private viewBottom = 0;
    private dragStartY = 0;
    private dragScrollStart = 0;
    private dragging = false;
    private cards: CardRec[] = [];
    private detailMark?: {
        item: UnlockItem;
        kind: 'skin' | 'theme';
        x: number;
        y: number;
        w: number;
        h: number;
    };

    constructor() {
        super('Collection');
    }

    create(): void {
        this.tab = 'skins';
        this.detail = undefined;
        this.scrollY = 0;
        fadeIn(this);
        this.cameras.main.setBackgroundColor('#142038');
        this.bgG = this.add.graphics().setDepth(0);
        this.content = this.add.container(0, 0).setDepth(10);
        this.header = this.add.container(0, 0).setDepth(100);
        this.footer = this.add.container(0, 0).setDepth(110);
        this.detailG = this.add.graphics().setDepth(120);
        this.rebuild();
        this.bindScroll();
        this.scale.on('resize', this.rebuild, this);
        this.events.once('shutdown', () => {
            this.scale.off('resize', this.rebuild, this);
            this.input.off('wheel', this.onWheel, this);
            this.input.off('pointerdown', this.onPointerDown, this);
            this.input.off('pointermove', this.onPointerMove, this);
            this.input.off('pointerup', this.onPointerUp, this);
        });
    }

    update(_t: number, dtMs: number): void {
        this.timeSec += Math.min(0.05, dtMs / 1000);
        this.paintBg();
        this.paintCardPreviews();
        this.paintDetail();
    }

    private clearOverlay(): void {
        for (const obj of this.overlay) {
            try {
                obj.destroy();
            } catch {
                /* ignore */
            }
        }
        this.overlay = [];
        this.detailMark = undefined;
    }

    private clearLayer(c: Phaser.GameObjects.Container): void {
        c.removeAll(true);
    }

    private bindScroll(): void {
        this.input.on('wheel', this.onWheel, this);
        this.input.on('pointerdown', this.onPointerDown, this);
        this.input.on('pointermove', this.onPointerMove, this);
        this.input.on('pointerup', this.onPointerUp, this);
    }

    private onWheel = (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number): void => {
        if (this.detail) return;
        this.setScroll(this.scrollY + dy * 0.6);
    };

    private onPointerDown = (pointer: Phaser.Input.Pointer): void => {
        if (this.detail) return;
        if (pointer.y < this.viewTop || pointer.y > this.viewBottom) return;
        this.dragging = true;
        this.dragStartY = pointer.y;
        this.dragScrollStart = this.scrollY;
    };

    private onPointerMove = (pointer: Phaser.Input.Pointer): void => {
        if (!this.dragging || this.detail) return;
        this.setScroll(this.dragScrollStart - (pointer.y - this.dragStartY));
    };

    private onPointerUp = (): void => {
        this.dragging = false;
    };

    private setScroll(next: number): void {
        this.scrollY = clamp(next, 0, this.maxScroll);
        this.content.y = this.viewTop - this.scrollY;
    }

    private goHome = (): void => {
        playUi();
        if (this.detail) {
            this.detail = undefined;
            this.rebuild();
            return;
        }
        goTo(this, 'Home');
    };

    private rebuild = (): void => {
        try {
            this.clearOverlay();
            this.clearLayer(this.header);
            this.clearLayer(this.footer);
            this.clearLayer(this.content);
            this.cards = [];

            const L = computeLayout(this.scale.width, this.scale.height);
            const progress = getProgress();
            // Use tabs whenever vertical space is tight OR on phones — keeps Back visible.
            const useTabs = L.cssW < 900 || L.cssH < 820;

            const pad = u(L, 16);
            const titleSize = Math.min(u(L, 28), Math.round(L.height * 0.045));
            const walletH = Math.max(u(L, 32), Math.round(L.height * 0.04));
            const tabH = useTabs ? Math.max(u(L, 32), Math.round(L.height * 0.038)) : 0;
            const headerH =
                L.safeTop + pad + titleSize + u(L, 10) + walletH + (useTabs ? u(L, 10) + tabH : 0) + u(L, 12);
            const footerH = L.safeBottom + u(L, 64);

            this.viewTop = headerH;
            this.viewBottom = L.height - footerH;

            // —— Fixed header bar (never scrolls) ——
            const headerBg = this.add.rectangle(L.width / 2, headerH / 2, L.width, headerH, 0x0c1528, 0.92);
            this.header.add(headerBg);

            let hy = L.safeTop + pad + titleSize * 0.5;
            this.header.add(makeLabel(this, L.width / 2, hy, 'Collection', titleSize, '#f2e8d5', 'bold'));
            hy += titleSize * 0.5 + u(L, 10) + walletH * 0.5;

            const walletW = Math.min(u(L, 200), L.width * 0.55);
            this.header.add(
                this.add.rectangle(L.width / 2, hy, walletW, walletH, 0x0a1220, 0.9).setStrokeStyle(2, 0xf0c85a, 0.7),
            );
            this.header.add(
                makeLabel(this, L.width / 2, hy, `◉ ${progress.shards} coins`, Math.max(12, u(L, 15)), '#f0c85a', 'bold'),
            );
            hy += walletH * 0.5 + u(L, 10);

            if (useTabs) {
                hy += tabH * 0.5;
                this.addTab(L, L.width * 0.32, hy, tabH, 'Skins', this.tab === 'skins', () => {
                    this.tab = 'skins';
                    this.detail = undefined;
                    this.scrollY = 0;
                    this.rebuild();
                });
                this.addTab(L, L.width * 0.68, hy, tabH, 'Skies', this.tab === 'themes', () => {
                    this.tab = 'themes';
                    this.detail = undefined;
                    this.scrollY = 0;
                    this.rebuild();
                });
            }

            // —— Fixed footer with Home ——
            const footerBg = this.add.rectangle(
                L.width / 2,
                L.height - footerH / 2,
                L.width,
                footerH,
                0x0c1528,
                0.94,
            );
            this.footer.add(footerBg);

            const homeBtn = makeButton(this, L, L.width / 2, L.height - L.safeBottom - u(L, 32), 'Home', this.goHome);
            this.footer.add(homeBtn);

            // —— Scrollable catalog ——
            let cy = u(L, 10);
            if (useTabs) {
                const items = this.tab === 'skins' ? SKINS : THEMES;
                const kind = this.tab === 'skins' ? 'skin' : 'theme';
                cy = this.drawGrid(L, items, kind, cy, useTabs && L.cssW < 720 ? 2 : Math.min(5, items.length), progress.shards);
            } else {
                cy = this.addSectionLabel(L, cy, 'Block skins');
                cy = this.drawGrid(L, SKINS, 'skin', cy, 5, progress.shards);
                cy += u(L, 16);
                cy = this.addSectionLabel(L, cy, 'Sky themes');
                cy = this.drawGrid(L, THEMES, 'theme', cy, 5, progress.shards);
            }
            cy += u(L, 16);

            const viewH = Math.max(40, this.viewBottom - this.viewTop);
            this.maxScroll = Math.max(0, cy - viewH);
            this.scrollY = clamp(this.scrollY, 0, this.maxScroll);
            this.content.y = this.viewTop - this.scrollY;

            if (this.maxScroll > 4 && !this.detail) {
                const hint = makeLabel(this, L.width / 2, this.viewBottom - u(L, 8), '↕ scroll', u(L, 11), '#9eb6d4');
                hint.setDepth(105).setAlpha(0.7);
                this.footer.add(hint);
            }

            this.paintBg();
            this.paintCardPreviews();
            if (this.detail) this.drawDetail(L, progress.shards);
        } catch (err) {
            console.error('[collection] rebuild failed', err);
            // Emergency Home escape if layout blows up.
            try {
                const L = computeLayout(this.scale.width, this.scale.height);
                const emergency = makeButton(this, L, L.width / 2, L.height - 40, 'Home', this.goHome);
                emergency.setDepth(999);
                this.footer.add(emergency);
            } catch {
                /* ignore */
            }
        }
    };

    private addTab(
        L: Layout,
        x: number,
        y: number,
        h: number,
        label: string,
        on: boolean,
        click: () => void,
    ): void {
        const bg = this.add
            .rectangle(x, y, u(L, 120), h, on ? 0x2a5080 : 0x1a2436, 0.95)
            .setStrokeStyle(2, on ? 0x6ec8ff : 0x3a4a60, 0.9)
            .setInteractive({ useHandCursor: true });
        this.header.add(bg);
        this.header.add(makeLabel(this, x, y, label, u(L, 14), on ? '#f2e8d5' : '#9eb6d4', 'bold'));
        bg.on('pointerup', () => {
            playUi();
            click();
        });
    }

    private addSectionLabel(L: Layout, y: number, text: string): number {
        this.content.add(makeLabel(this, L.width / 2, y + u(L, 8), text, u(L, 14), '#9eb6d4', 'bold'));
        return y + u(L, 26);
    }

    private drawGrid(
        L: Layout,
        items: UnlockItem[],
        kind: 'skin' | 'theme',
        topY: number,
        cols: number,
        coins: number,
    ): number {
        const progress = getProgress();
        const unlocked = kind === 'skin' ? progress.unlockedSkins : progress.unlockedThemes;
        const equipped = kind === 'skin' ? progress.equippedSkin : progress.equippedTheme;
        const padX = Math.max(u(L, 12), L.safeLeft + u(L, 8));
        const contentW = L.width - padX * 2;
        const gap = u(L, 10);
        const cardW = Math.floor((contentW - (cols - 1) * gap) / cols);
        const cardH = Math.round(Math.max(u(L, 160), Math.min(u(L, 200), cardW * 1.35)));

        for (let i = 0; i < items.length; i++) {
            const item = items[i]!;
            const col = i % cols;
            const row = Math.floor(i / cols);
            const x = padX + col * (cardW + gap) + cardW / 2;
            const y = topY + row * (cardH + gap) + cardH / 2;
            this.drawCard(L, item, kind, x, y, cardW, cardH, unlocked, equipped, coins);
        }
        return topY + Math.ceil(items.length / cols) * (cardH + gap);
    }

    private drawCard(
        L: Layout,
        item: UnlockItem,
        kind: 'skin' | 'theme',
        x: number,
        y: number,
        w: number,
        h: number,
        unlocked: string[],
        equipped: string,
        coins: number,
    ): void {
        const owned = unlocked.includes(item.id);
        const eq = equipped === item.id;
        const canBuy = !owned && coins >= item.cost;
        const frame = eq ? 0xa8e07a : RARITY_FRAME[item.rarity];

        const root = this.add.container(x, y);
        this.content.add(root);

        const bg = this.add
            .rectangle(0, 0, w, h, 0x1a2740, 1)
            .setStrokeStyle(Math.max(2, u(L, 3)), frame, 1)
            .setInteractive({ useHandCursor: true });
        root.add(bg);
        root.add(this.add.rectangle(0, -h * 0.16, w * 0.88, h * 0.48, 0x243656, 1));

        const preview = this.add.graphics();
        root.add(preview);
        this.cards.push({ item, kind, w, h, owned, canBuy, preview });

        root.add(makeLabel(this, 0, h * 0.22, item.name, Math.max(11, u(L, 13)), '#f2e8d5', 'bold'));
        root.add(
            makeLabel(
                this,
                0,
                h * 0.32,
                RARITY_LABEL[item.rarity],
                Math.max(9, u(L, 10)),
                `#${RARITY_FRAME[item.rarity].toString(16).padStart(6, '0')}`,
            ),
        );

        if (eq) root.add(makeLabel(this, w * 0.34, -h * 0.42, '✓', u(L, 16), '#a8e07a', 'bold'));
        else if (!owned) root.add(makeLabel(this, w * 0.34, -h * 0.42, '🔒', u(L, 14), '#f2e8d5'));

        if (!owned) {
            const barW = w * 0.72;
            const barH = u(L, 8);
            const by = h * 0.4;
            root.add(this.add.rectangle(0, by, barW, barH, 0x0a1220, 0.85));
            const fill = Math.min(1, item.cost <= 0 ? 1 : coins / item.cost);
            root.add(
                this.add.rectangle(
                    -barW / 2 + (barW * fill) / 2,
                    by,
                    Math.max(3, barW * fill),
                    barH,
                    canBuy ? 0xa8e07a : 0xf0c85a,
                    1,
                ),
            );
            root.add(
                makeLabel(
                    this,
                    0,
                    by + u(L, 14),
                    canBuy ? `Buy · ${item.cost}` : `${Math.min(coins, item.cost)} / ${item.cost}`,
                    Math.max(10, u(L, 11)),
                    canBuy ? '#a8e07a' : '#f0c85a',
                    'bold',
                ),
            );
        } else {
            root.add(
                makeLabel(
                    this,
                    0,
                    h * 0.42,
                    eq ? 'Equipped' : 'Equip',
                    Math.max(11, u(L, 12)),
                    eq ? '#a8e07a' : '#b8ecff',
                    'bold',
                ),
            );
        }

        bg.on('pointerup', (pointer: Phaser.Input.Pointer) => {
            if (Math.abs(pointer.y - this.dragStartY) > 14) return;
            playUi();
            this.detail = item;
            this.detailKind = kind;
            this.rebuild();
        });
    }

    private drawDetail(L: Layout, coins: number): void {
        const item = this.detail!;
        const kind = this.detailKind;
        const progress = getProgress();
        const unlocked = kind === 'skin' ? progress.unlockedSkins : progress.unlockedThemes;
        const owned = unlocked.includes(item.id);
        const canBuy = !owned && coins >= item.cost;

        const dim = this.add.rectangle(L.width / 2, L.height / 2, L.width, L.height, 0x05060f, 0.75).setDepth(115);
        this.overlay.push(dim);

        const panelW = Math.min(L.width * 0.86, u(L, 360));
        const panelH = Math.min(L.height * 0.66, u(L, 400));
        const panel = this.add
            .rectangle(L.width / 2, L.height * 0.45, panelW, panelH, 0x152038, 1)
            .setStrokeStyle(u(L, 3), RARITY_FRAME[item.rarity], 1)
            .setDepth(116);
        this.overlay.push(panel);

        const px = L.width / 2;
        const py = L.height * 0.38;
        this.overlay.push(makeLabel(this, px, py - u(L, 120), item.name, u(L, 26), '#f2e8d5', 'bold').setDepth(117));
        this.overlay.push(makeLabel(this, px, py - u(L, 90), item.blurb, u(L, 13), '#9eb6d4').setDepth(117));
        this.detailMark = { item, kind, x: px, y: py - u(L, 10), w: u(L, 200), h: u(L, 140) };

        const actionY = py + u(L, 100);
        const primary = makeButton(
            this,
            L,
            px,
            actionY,
            owned ? 'Equip' : canBuy ? `Buy ◉ ${item.cost}` : `Need ◉ ${item.cost}`,
            () => {
                playUi();
                if (!owned) {
                    if (!canBuy) {
                        showToast(this, L, `Need ${item.cost} coins`, '#f08a5a');
                        return;
                    }
                    if (unlockItem(kind, item.id, item.cost)) {
                        equipItem(kind, item.id);
                        showToast(this, L, `Bought ${item.name}!`, '#a8e07a');
                        this.detail = undefined;
                        this.rebuild();
                    }
                    return;
                }
                equipItem(kind, item.id);
                showToast(this, L, `${item.name} equipped`, '#b8ecff');
                this.detail = undefined;
                this.rebuild();
            },
        );
        primary.setDepth(117);
        this.overlay.push(primary);

        const closeBtn = makeButton(this, L, px, actionY + u(L, 56), 'Close', () => {
            playUi();
            this.detail = undefined;
            this.rebuild();
        });
        closeBtn.setDepth(117);
        this.overlay.push(closeBtn);
        this.paintDetail();
    }

    private paintBg(): void {
        try {
            const L = computeLayout(this.scale.width, this.scale.height);
            this.bgG.clear();
            drawSkyBackdrop(this.bgG, L.width, L.height, 0, this.timeSec, getProgress().equippedTheme, 0.4);
        } catch {
            this.bgG.clear();
            this.bgG.fillStyle(0x142038, 1);
            this.bgG.fillRect(0, 0, this.scale.width, this.scale.height);
        }
    }

    private paintCardPreviews(): void {
        for (const card of this.cards) {
            try {
                const g = card.preview;
                g.clear();
                const alpha = card.owned || card.canBuy ? 1 : 0.7;
                const areaW = card.w * 0.82;
                const areaH = card.h * 0.44;
                const top = -card.h * 0.4;
                g.fillStyle(card.item.preview[0] ?? 0x6ec8ff, 0.3 * alpha);
                g.fillRect(-areaW / 2, top, areaW, areaH);
                if (card.kind === 'theme') {
                    drawThemeCardArt(g, card.item.id, -areaW / 2, top, areaW, areaH, this.timeSec, alpha);
                } else {
                    drawSkinStackPreview(
                        g,
                        card.item.id,
                        0,
                        top + areaH * 0.62,
                        Math.min(areaW, areaH) * 0.38,
                        this.timeSec,
                        5,
                    );
                }
            } catch {
                const g = card.preview;
                g.clear();
                g.fillStyle(card.item.preview[0] ?? 0x6ec8ff, 0.95);
                g.fillRect(-card.w * 0.4, -card.h * 0.4, card.w * 0.8, card.h * 0.42);
            }
        }
    }

    private paintDetail(): void {
        this.detailG.clear();
        if (!this.detailMark) return;
        const d = this.detailMark;
        try {
            if (d.kind === 'theme') {
                drawThemeCardArt(this.detailG, d.item.id, d.x - d.w / 2, d.y - d.h / 2, d.w, d.h, this.timeSec, 1);
            } else {
                drawSkinStackPreview(this.detailG, d.item.id, d.x, d.y, d.w * 0.22, this.timeSec, 5);
            }
        } catch {
            this.detailG.fillStyle(d.item.preview[0] ?? 0x6ec8ff, 1);
            this.detailG.fillRect(d.x - d.w / 2, d.y - d.h / 2, d.w, d.h);
        }
    }
}
