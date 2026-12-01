import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'levels');
fs.mkdirSync(outDir, { recursive: true });

const names = [
    'Isle Spark', 'First Lift', 'Cloud Step', 'Warm Draft', 'Soft Shelf',
    'Amber Rise', 'Twin Perfect', 'Narrow Dawn', 'Breeze Cut', 'Sunledge',
    'Coral Stack', 'Fifteen High', 'Pink Drift', 'Steady Hand', 'Glow Spur',
    'Violet Mile', 'Windy Fifteen', 'Crystal Tip', 'Combo Warmup', 'Ridge 20',
    'Ember Needle', 'Moving Pier', 'Sky Latch', 'Dusk Ladder', 'Tight Glass',
    'Gale Practice', 'Night Rung', 'Score Chase', 'Blue Spire', 'Storm Shelf',
    'Star Steps', 'Thin Horizon', 'Burst Climb', 'Orbit Edge', 'Quiet 25',
    'Nebula Notch', 'Timed Ascent', 'Silver Comb', 'Drifting Base', 'High 30',
    'Pulse Tower', 'Frost Pane', 'Double Gale', 'Shard Ladder', 'Crown 35',
    'Void Warmup', 'Turbo Lift', 'Mirror Cut', 'Last Light', 'Summit 40',
    'Ion Needle', 'Rush Window', 'Deep Stack', 'Aurora Gate', 'Sky 45',
    'Plasma Ridge', 'Hyper Breeze', 'Final Shelf', 'Orbit Crown', 'Apex 50',
];

function level(id) {
    const i = id - 1;
    const name = names[i] ?? `Level ${id}`;
    const modifiers = {};

    let goal;
    let stars;

    if (id <= 5) {
        goal = { type: 'height', target: 5 + id };
        stars = [0, Math.floor(goal.target * 0.4), Math.floor(goal.target * 0.7)];
    } else if (id === 6) {
        goal = { type: 'perfects', target: 3 };
        stars = [3, 5, 8];
    } else if (id === 8 || id === 25 || id === 32) {
        goal = { type: 'height', target: 12 + Math.floor(id / 5) };
        modifiers.startSize = id === 8 ? 0.7 : id === 25 ? 0.55 : 0.45;
        stars = [0, 4, 8];
    } else if (id === 9 || id === 17 || id === 26 || id === 42 || id === 57) {
        goal = { type: 'height', target: 10 + Math.floor(id / 4) };
        modifiers.wind = 0.12 + (id % 5) * 0.04;
        stars = [0, 3, 7];
    } else if (id === 19 || id === 38) {
        goal = { type: 'combo', target: id === 19 ? 5 : 8 };
        stars = [goal.target, goal.target + 2, goal.target + 4];
    } else if (id === 22 || id === 39) {
        goal = { type: 'height', target: 15 };
        modifiers.movingBase = true;
        stars = [0, 4, 8];
    } else if (id === 28) {
        goal = { type: 'score', target: 40 };
        stars = [40, 55, 70];
    } else if (id === 33 || id === 47) {
        goal = { type: 'height', target: 18 };
        modifiers.speedBurstAt = 8;
        modifiers.speedMult = 2;
        stars = [0, 5, 10];
    } else if (id === 37 || id === 52) {
        goal = { type: 'height', target: 14 };
        modifiers.timeLimit = id === 37 ? 55 : 45;
        stars = [0, 4, 9];
    } else if (id % 10 === 0) {
        const target = 10 + id / 2;
        goal = { type: 'height', target };
        stars = [0, Math.floor(target * 0.35), Math.floor(target * 0.6)];
    } else if (id > 40 && id % 3 === 0) {
        goal = { type: 'perfects', target: 6 + Math.floor((id - 40) / 3) };
        stars = [goal.target, goal.target + 2, goal.target + 5];
        if (id > 50) modifiers.wind = 0.18;
    } else {
        const target = Math.min(50, 8 + Math.floor(id * 0.7));
        goal = { type: 'height', target };
        stars = [0, Math.max(2, Math.floor(target * 0.3)), Math.max(4, Math.floor(target * 0.55))];
        if (id > 30 && id % 4 === 0) modifiers.wind = 0.1 + (id % 7) * 0.02;
        if (id > 35 && id % 5 === 0) modifiers.startSize = 0.6;
        if (id > 45 && id % 6 === 0) {
            modifiers.speedBurstAt = 10;
            modifiers.speedMult = 1.75;
        }
    }

    const entry = { id, name, goal, stars };
    if (Object.keys(modifiers).length) entry.modifiers = modifiers;
    return entry;
}

const catalog = [];
for (let id = 1; id <= 60; id++) {
    const entry = level(id);
    catalog.push(entry);
    fs.writeFileSync(path.join(outDir, `level_${String(id).padStart(2, '0')}.json`), `${JSON.stringify(entry, null, 2)}\n`);
}
fs.writeFileSync(path.join(outDir, 'catalog.json'), `${JSON.stringify({ levels: catalog }, null, 2)}\n`);
console.log(`Wrote ${catalog.length} levels to ${outDir}`);
