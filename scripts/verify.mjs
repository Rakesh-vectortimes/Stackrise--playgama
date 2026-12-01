import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];

function run(label, command, args) {
    console.log(`\n=== ${label} ===`);
    const started = Date.now();
    const result = spawnSync(command, args, {
        cwd: root,
        stdio: 'inherit',
        shell: process.platform === 'win32',
        env: process.env,
    });
    const ok = result.status === 0;
    results.push({ label, ok, ms: Date.now() - started });
    if (!ok) {
        printSummary();
        process.exit(result.status || 1);
    }
}

function printSummary() {
    console.log('\n=== VERIFY SUMMARY ===');
    for (const row of results) {
        console.log(`${row.ok ? 'PASS' : 'FAIL'}  ${row.label}  (${row.ms}ms)`);
    }
}

const e2eRoot = path.join(root, 'dist-e2e');
fs.rmSync(e2eRoot, { recursive: true, force: true });
fs.mkdirSync(path.join(e2eRoot, 'game'), { recursive: true });

run('build', 'npm', ['run', 'build']);
run('unit', 'npx', ['vitest', 'run']);
run('dist-check', 'node', ['scripts/check-dist.mjs']);

for (const name of fs.readdirSync(path.join(root, 'dist'))) {
    fs.cpSync(path.join(root, 'dist', name), path.join(e2eRoot, 'game', name), { recursive: true });
}

// Simulate Playgama moving index.html under __patch__/ (inline must not hang boot).
const patchDir = path.join(e2eRoot, 'game', '__patch__', 'test');
fs.mkdirSync(patchDir, { recursive: true });
fs.copyFileSync(path.join(e2eRoot, 'game', 'index.html'), path.join(patchDir, 'index.html'));

run('e2e', 'npx', ['playwright', 'test']);
run('zip', 'npm', ['run', 'zip']);

const zip = 'D:\\Own Apps\\Stackrise.zip';
const sizeMB = (fs.statSync(zip).size / (1024 * 1024)).toFixed(1);
printSummary();
console.log(`zip=${zip}`);
console.log(`sizeMB=${sizeMB}`);
console.log(`screens=${path.join(root, 'test-results', 'screens')}`);
console.log(`
=== UPLOAD CHECKLIST ===
1. On Playgama: Delete the old build → upload the new zip → wait about 5 minutes → refresh.
2. Warning meanings:
   - "never reported that the game was ready" → game_ready didn't fire. Check .cursor/rules/playgama.mdc §2.
   - "Bridge never initialized" → initialize() didn't run in their checker. Check §1–2 (local SDK, inline init, classic scripts).
3. Update in Sandbox → hard-reload the play page → console: game_ready sent playgama_sandbox, NO 404s.
4. Test interstitial + rewarded on a real phone on the sandbox link (localhost mock never shows real ads).
5. Don't replay the live sandbox link a lot yourself — it skews stats.
`);
