import { AUTO, CANVAS, Game, Scale } from 'phaser';
import { isPlatformMuted, setPlatformMuted } from './audio';
import { bindPauseGame, isHostPaused, setPauseReason } from './pause';
import { fitGame, pixelRatio } from './screen';
import { Boot } from './scenes/Boot';
import { CollectionScene } from './scenes/CollectionScene';
import { HomeScene } from './scenes/HomeScene';
import { LevelSelectScene } from './scenes/LevelSelectScene';
import { PlayScene } from './scenes/PlayScene';
import { SettingsScene } from './scenes/SettingsScene';
import { equipItem, unlockItem } from './progress';
import { loadSettings } from './settings';

/** Prefer WebGL; use Canvas under automation / explicit opt-in (avoids GPU process crashes). */
function rendererType(): typeof CANVAS | typeof AUTO {
    try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('canvas') === '1') return CANVAS;
        if (navigator.webdriver) return CANVAS;
        const probe = document.createElement('canvas');
        const gl =
            probe.getContext('webgl', { failIfMajorPerformanceCaveat: true }) ||
            probe.getContext('experimental-webgl');
        if (!gl) return CANVAS;
    } catch {
        return CANVAS;
    }
    return AUTO;
}

const StartGame = (parent: string) => {
    loadSettings();
    const type = rendererType();
    const config: Phaser.Types.Core.GameConfig = {
        type,
        parent,
        backgroundColor: '#1a2740',
        banner: false,
        // Start at a phone portrait size; fitGame() resizes after the canvas exists.
        width: 390,
        height: 844,
        scale: {
            mode: Scale.NONE,
            autoCenter: Scale.CENTER_BOTH,
        },
        scene: [Boot, HomeScene, PlayScene, SettingsScene, LevelSelectScene, CollectionScene],
        input: {
            activePointers: 3,
        },
        render: {
            antialias: true,
            antialiasGL: type !== CANVAS,
            roundPixels: false,
            powerPreference: 'default',
            failIfMajorPerformanceCaveat: false,
        },
    };

    const game = new Game(config);
    bindPauseGame(game);
    const fit = () => fitGame(game);
    const stopAll = () => {
        for (const key of ['Home', 'Play', 'Settings', 'LevelSelect', 'Collection']) {
            if (game.scene.isActive(key) || game.scene.isSleeping(key)) game.scene.stop(key);
        }
    };
    window.__SR = {
        game,
        scene: (key: string) => game.scene.getScene(key),
        startEndless() {
            stopAll();
            game.scene.start('Play', { mode: 'endless' });
        },
        startLevel(levelId: number) {
            stopAll();
            game.scene.start('Play', { mode: 'sky', levelId });
        },
        getTower() {
            const play = game.scene.getScene('Play') as PlayScene | null;
            return play?.getTower() ?? null;
        },
        botPerfectDrops(count: number) {
            const play = game.scene.getScene('Play') as PlayScene | null;
            return play?.botPerfectDrops(count) ?? 0;
        },
        forceMiss() {
            const play = game.scene.getScene('Play') as PlayScene | null;
            play?.forceMissForTests();
        },
        restartFast() {
            const play = game.scene.getScene('Play') as PlayScene | null;
            return play?.restartFastForTests() ?? -1;
        },
        mockRewardedContinue() {
            const play = game.scene.getScene('Play') as PlayScene | null;
            play?.mockRewardedContinue();
        },
        openLevelSelect() {
            stopAll();
            game.scene.start('LevelSelect');
        },
        openCollection() {
            stopAll();
            game.scene.start('Collection');
        },
        equipForTests(skinId: string, themeId: string) {
            unlockItem('skin', skinId, 0);
            unlockItem('theme', themeId, 0);
            equipItem('skin', skinId);
            equipItem('theme', themeId);
        },
        setHostPaused: (paused: boolean) => setPauseReason('platform', paused),
        setHostMuted: setPlatformMuted,
        isHostPaused,
        isHostMuted: isPlatformMuted,
        setAdState(kind: 'interstitial' | 'rewarded', state: string) {
            if (state === 'opened' || state === 'loading') setPauseReason(kind, true);
            else if (state === 'closed' || state === 'failed') setPauseReason(kind, false);
            else if (kind === 'rewarded' && state === 'rewarded') setPauseReason('rewarded', true);
            if (kind === 'rewarded') {
                const play = game.scene.getScene('Play') as PlayScene | null;
                play?.onRewardedAdState(state);
            }
        },
    };

    document.addEventListener('visibilitychange', () => {
        setPauseReason('visibility', document.hidden);
    });

    const safeFit = () => {
        try {
            if (game.canvas) fit();
        } catch {
            /* ignore early boot races */
        }
    };
    window.setTimeout(() => {
        safeFit();
        game.scale.on('resize', safeFit);
        window.addEventListener('resize', safeFit);
        window.addEventListener('orientationchange', safeFit);
        window.visualViewport?.addEventListener('resize', safeFit);
        const parentEl = document.getElementById(parent);
        if (parentEl && typeof ResizeObserver !== 'undefined') {
            const observer = new ResizeObserver(() => safeFit());
            observer.observe(parentEl);
        }
    }, 0);

    void pixelRatio;
    return game;
};

declare global {
    interface Window {
        __SR?: {
            game: Game;
            scene: (key: string) => Phaser.Scene | null;
            startEndless: () => void;
            startLevel: (levelId: number) => void;
            getTower: () => import('../core/tower').TowerGame | null;
            botPerfectDrops: (count: number) => number;
            forceMiss: () => void;
            restartFast: () => number;
            mockRewardedContinue: () => void;
            openLevelSelect: () => void;
            openCollection: () => void;
            equipForTests: (skinId: string, themeId: string) => void;
            setHostPaused: (paused: boolean) => void;
            setHostMuted: (muted: boolean) => void;
            isHostPaused: () => boolean;
            isHostMuted: () => boolean;
            setAdState: (kind: 'interstitial' | 'rewarded', state: string) => void;
        };
    }
}

export default StartGame;
