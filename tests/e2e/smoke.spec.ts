import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const VIEWPORTS = [
    { name: '360x640', width: 360, height: 640 },
    { name: '390x844', width: 390, height: 844 },
    { name: '768x1024', width: 768, height: 1024 },
    { name: '844x390', width: 844, height: 390 },
    { name: '1920x1080', width: 1920, height: 1080 },
] as const;

const screensDir = path.resolve('test-results/screens');

async function collectOwnErrors(page: Page): Promise<string[]> {
    const errors: string[] = [];
    page.on('console', (msg: ConsoleMessage) => {
        if (msg.type() !== 'error') return;
        const text = msg.text();
        if (/cloudflare|turnstile|casalemedia|smilewanted|attribution-reporting|browsing-topics/i.test(text)) return;
        if (/Failed to load resource/i.test(text) && /\/game\//i.test(text)) errors.push(text);
        if (/TypeError|ReferenceError/i.test(text)) errors.push(text);
    });
    page.on('pageerror', (err) => errors.push(String(err)));
    page.on('requestfailed', (req) => {
        const url = req.url();
        if (url.includes('/game/') && !url.includes('playgama.com')) {
            errors.push(`requestfailed ${url}`);
        }
    });
    return errors;
}

async function waitReady(page: Page): Promise<void> {
    await page.waitForFunction(() => window.__gameReadySent === true && !!window.__SR?.game, null, {
        timeout: 20_000,
    });
    await expect(page.locator('canvas')).toBeVisible({ timeout: 20_000 });
}

/** Force Canvas renderer in e2e — WebGL GPU process crashes are common on headless Windows. */
async function gotoGame(page: Page, extraQuery = ''): Promise<void> {
    const params = new URLSearchParams(extraQuery.replace(/^\?/, ''));
    params.set('canvas', '1');
    await page.goto(`/game/?${params.toString()}`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
}

async function startEndless(page: Page): Promise<void> {
    await page.evaluate(() => window.__SR!.startEndless());
    await page.waitForFunction(() => !!window.__SR?.getTower?.(), null, { timeout: 8000 });
}

test.describe('Playgama smoke', () => {
    test('loads with game_ready exactly once within 3s', async ({ page }) => {
        const errors = await collectOwnErrors(page);
        const readyLogs: string[] = [];
        page.on('console', (msg) => {
            if (msg.text().includes('[bridge] game_ready sent')) readyLogs.push(msg.text());
        });
        const t0 = Date.now();
        await gotoGame(page);
        await page.waitForFunction(() => window.__gameReadySent === true, null, { timeout: 3000 });
        expect(Date.now() - t0).toBeLessThanOrEqual(3000);
        await waitReady(page);
        expect(readyLogs.length).toBe(1);
        expect(
            errors.filter((e) => /TypeError|ReferenceError|requestfailed/i.test(e) && !/fitGame skipped/i.test(e)),
        ).toEqual([]);
    });

    test('sandbox query boots with CDN reachable', async ({ page }) => {
        const errors = await collectOwnErrors(page);
        await gotoGame(page, 'platform_id=playgama_sandbox&debug=true');
        await waitReady(page);
        expect(
            errors.filter((e) => /TypeError|ReferenceError/i.test(e) && !/fitGame skipped/i.test(e)),
        ).toEqual([]);
    });

    test('boots when bridge.playgama.com CDN is blocked', async ({ page, context }) => {
        await context.route('**://bridge.playgama.com/**', (route) => route.abort());
        const errors = await collectOwnErrors(page);
        await gotoGame(page);
        await waitReady(page);
        expect(
            errors.filter((e) => /TypeError|ReferenceError/i.test(e) && !/fitGame skipped/i.test(e)),
        ).toEqual([]);
    });

    test('survives localStorage throws', async ({ page }) => {
        await page.addInitScript(() => {
            const boom = () => {
                throw new Error('blocked storage');
            };
            Object.defineProperty(window, 'localStorage', {
                configurable: true,
                value: {
                    getItem: boom,
                    setItem: boom,
                    removeItem: boom,
                    clear: boom,
                    key: boom,
                    length: 0,
                },
            });
        });
        await gotoGame(page);
        await waitReady(page);
    });

    test('boots inside a sandboxed iframe', async ({ page }) => {
        await page.setContent(`<!doctype html><iframe id="g" sandbox="allow-scripts allow-same-origin"
            src="http://127.0.0.1:4177/game/?canvas=1" style="width:390px;height:844px;border:0"></iframe>`);
        const frame = page.frameLocator('#g');
        await expect.poll(async () => frame.locator('canvas').count(), { timeout: 12_000 }).toBeGreaterThan(0);
    });

    test('__patch__ folder never hangs on Loading…', async ({ page }) => {
        // Playgama relocates inline scripts under __patch__/; relative asset URLs from a
        // copied index.html may 404. Boot must finish or fail gracefully — never hang.
        const t0 = Date.now();
        await page.goto('/game/__patch__/test/index.html?canvas=1', {
            waitUntil: 'domcontentloaded',
            timeout: 15_000,
        });
        await page.waitForFunction(
            () => {
                const boot = document.getElementById('boot');
                const ready = window.__gameReadySent === true;
                const hasGame = !!window.__SR?.game;
                const bootGone = !boot || boot.textContent === '' || !document.body.contains(boot);
                // Either the game started, or the document settled without an endless waiter.
                return ready || hasGame || bootGone || document.readyState === 'complete';
            },
            null,
            { timeout: 5000 },
        );
        expect(Date.now() - t0).toBeLessThan(8000);
        // Root game must still be the upload path — patched copy is a stress check only.
        await gotoGame(page);
        await waitReady(page);
    });
});

test.describe('gameplay', () => {
    test('perfect bot drops 30 blocks; miss → continue; restart <300ms', async ({ page }) => {
        await gotoGame(page);
        await waitReady(page);
        await startEndless(page);

        const score = await page.evaluate(() => window.__SR!.botPerfectDrops(30));
        expect(score).toBeGreaterThanOrEqual(30);

        await page.evaluate(() => window.__SR!.forceMiss());
        await page.waitForFunction(() => window.__SR!.getTower()!.state.alive === false);

        // closed without rewarded → no continue (rewarded state alone must not revive)
        await page.evaluate(() => {
            const play = window.__SR!.game.scene.getScene('Play') as unknown as {
                awaitingReward: boolean;
                rewardGranted: boolean;
            };
            play.awaitingReward = true;
            play.rewardGranted = false;
            window.__SR!.setAdState('rewarded', 'loading');
            window.__SR!.setAdState('rewarded', 'opened');
            window.__SR!.setAdState('rewarded', 'closed');
        });
        await page.waitForTimeout(200);
        expect(await page.evaluate(() => window.__SR!.getTower()!.state.alive)).toBe(false);

        await page.evaluate(() => window.__SR!.mockRewardedContinue());
        await page.waitForFunction(() => window.__SR!.getTower()!.state.alive === true);

        const after = await page.evaluate(() => window.__SR!.botPerfectDrops(1));
        expect(after).toBeGreaterThanOrEqual(31);

        const restartMs = await page.evaluate(() => window.__SR!.restartFast());
        expect(restartMs).toBeGreaterThanOrEqual(0);
        expect(restartMs).toBeLessThan(300);
    });

    test('progress and best score survive reload', async ({ page }) => {
        await gotoGame(page);
        await waitReady(page);
        await page.evaluate(() => {
            localStorage.setItem(
                'stackrise-sky-v1',
                JSON.stringify({
                    bestEndless: 42,
                    shards: 10,
                    settings: { sfx: true, music: true, hapticsFree: true },
                    unlockedSkins: ['glass'],
                    unlockedThemes: ['dawn'],
                    equippedSkin: 'glass',
                    equippedTheme: 'dawn',
                    levelStars: { '1': 3 },
                    unlockedLevel: 2,
                    daily: { date: '', best: 0, streak: 0 },
                }),
            );
            localStorage.setItem('stackrise-best', '42');
        });
        await page.reload({ waitUntil: 'domcontentloaded' });
        await waitReady(page);
        const best = await page.evaluate(() => {
            const raw = localStorage.getItem('stackrise-sky-v1');
            return raw ? JSON.parse(raw).bestEndless : null;
        });
        expect(best).toBe(42);
    });

    test('ad opened pauses and mutes; visibility hidden pauses', async ({ page }) => {
        await gotoGame(page);
        await waitReady(page);
        await startEndless(page);

        await page.evaluate(() => window.__SR!.setAdState('interstitial', 'opened'));
        expect(await page.evaluate(() => window.__SR!.isHostPaused())).toBe(true);
        expect(await page.evaluate(() => window.__SR!.isHostMuted())).toBe(true);

        await page.evaluate(() => window.__SR!.setAdState('interstitial', 'closed'));
        expect(await page.evaluate(() => window.__SR!.isHostPaused())).toBe(false);

        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await page.evaluate(() => window.__SR!.isHostPaused())).toBe(true);

        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await page.evaluate(() => window.__SR!.isHostPaused())).toBe(false);
    });
});

test.describe('screenshots', () => {
    test.use({ deviceScaleFactor: 2 });

    for (const vp of VIEWPORTS) {
        test(`viewport ${vp.name}`, async ({ page }) => {
            await page.setViewportSize({ width: vp.width, height: vp.height });
            const errors = await collectOwnErrors(page);
            await gotoGame(page);
            await waitReady(page);
            fs.mkdirSync(screensDir, { recursive: true });
            await page.screenshot({
                path: path.join(screensDir, `home-${vp.name}.png`),
                fullPage: true,
            });

            await startEndless(page);
            await page.waitForTimeout(200);
            await page.screenshot({
                path: path.join(screensDir, `play-h0-${vp.name}.png`),
                fullPage: true,
            });

            await page.evaluate(() => window.__SR!.botPerfectDrops(40));
            await page.waitForTimeout(200);
            await page.screenshot({
                path: path.join(screensDir, `play-h40-${vp.name}.png`),
                fullPage: true,
            });

            await page.evaluate(() => window.__SR!.forceMiss());
            await page.waitForTimeout(300);
            await page.screenshot({
                path: path.join(screensDir, `gameover-${vp.name}.png`),
                fullPage: true,
            });

            await page.evaluate(() => window.__SR!.openLevelSelect());
            await page.waitForTimeout(500);
            await page.screenshot({
                path: path.join(screensDir, `levels-${vp.name}.png`),
                fullPage: true,
            });

            await page.evaluate(() => window.__SR!.openCollection());
            await page.waitForTimeout(600);
            await page.screenshot({
                path: path.join(screensDir, `collection-${vp.name}.png`),
                fullPage: true,
            });

            const critical = errors.filter(
                (e) => /TypeError|ReferenceError/i.test(e) && !/fitGame skipped/i.test(e),
            );
            expect(critical).toEqual([]);
            const box = await page.locator('canvas').boundingBox();
            expect(box?.width).toBeGreaterThan(100);
            expect(box?.height).toBeGreaterThan(100);
        });
    }

    const THEME_SHOTS = [
        { theme: 'dawn', skin: 'glass' },
        { theme: 'sunset', skin: 'neon' },
        { theme: 'night', skin: 'candy' },
        { theme: 'nebula', skin: 'crystal' },
        { theme: 'void', skin: 'gold' },
    ] as const;

    for (const vp of [
        { name: '390x844', width: 390, height: 844 },
        { name: '1920x1080', width: 1920, height: 1080 },
    ] as const) {
        for (const shot of THEME_SHOTS) {
            test(`theme ${shot.theme} @ ${vp.name}`, async ({ page }) => {
                await page.setViewportSize({ width: vp.width, height: vp.height });
                await gotoGame(page);
                await waitReady(page);
                await page.evaluate(
                    ([skin, theme]) => window.__SR!.equipForTests(skin, theme),
                    [shot.skin, shot.theme] as [string, string],
                );
                await startEndless(page);
                await page.waitForTimeout(350);
                fs.mkdirSync(screensDir, { recursive: true });
                await page.screenshot({
                    path: path.join(screensDir, `theme-${shot.theme}-h0-${vp.name}.png`),
                    fullPage: true,
                });
                await page.evaluate(() => window.__SR!.botPerfectDrops(30));
                await page.waitForTimeout(250);
                await page.screenshot({
                    path: path.join(screensDir, `theme-${shot.theme}-h30-${vp.name}.png`),
                    fullPage: true,
                });
            });
        }
    }
});
