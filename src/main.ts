import { initPlatform } from './game/bridge';
import StartGame from './game/main';
import { hydrateProgress } from './game/progress';

void (async () => {
    try {
        // Await the inline initialize(); never call bridge.initialize() again.
        await initPlatform();
        try {
            await Promise.race([
                hydrateProgress(),
                new Promise<void>((resolve) => window.setTimeout(resolve, 3000)),
            ]);
        } catch {
            /* Restricted storage must not block startup. */
        }
        StartGame('game-container');
    } catch (err) {
        console.error('[boot]', err);
        document.getElementById('boot')?.remove();
        try {
            StartGame('game-container');
        } catch (err2) {
            console.error('[boot]', err2);
        }
    }
})();
