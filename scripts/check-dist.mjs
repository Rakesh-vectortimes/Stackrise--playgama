import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

function fail(message) {
    console.error(`DIST CHECK FAIL: ${message}`);
    process.exit(1);
}

if (!fs.existsSync(path.join(dist, 'index.html'))) fail('dist/index.html missing');

const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
if (/type=["']module["']/i.test(html)) fail('type=module still present');
if (/crossorigin/i.test(html)) fail('crossorigin still present');
if (/modulepreload/i.test(html)) fail('modulepreload still present');
if (/bridge\.playgama\.com/i.test(html)) fail('CDN bridge tag present');
if (!html.includes('src="./playgama-bridge.js"')) fail('local playgama-bridge.js tag missing');
if (!/bridge\.initialize\s*\(/.test(html)) fail('inline bridge.initialize missing');
if (!/sendMessage\s*\(\s*['"]game_ready['"]\s*\)/.test(html)) fail('inline game_ready missing');
if (!/<script\s+src="\.\/assets\/index-[^"]+\.js"><\/script>/.test(html)) {
    fail('classic ./assets/index-*.js tag missing');
}

// Exact script order: bridge.js → inline init → classic bundle.
const bridgeAt = html.search(/<script\s+src="\.\/playgama-bridge\.js"><\/script>/i);
const initAt = html.search(/bridge\.initialize\s*\(/);
const bundleAt = html.search(/<script\s+src="\.\/assets\/index-[^"]+\.js"><\/script>/i);
const headEnd = html.search(/<\/head>/i);
const bodyAt = html.search(/<body\b/i);
if (bridgeAt < 0 || initAt < 0 || bundleAt < 0) fail('required script tags missing for order check');
if (!(bridgeAt < initAt && initAt < bundleAt)) {
    fail('script order must be playgama-bridge.js → inline init → classic bundle');
}
if (headEnd < 0 || bridgeAt > headEnd || initAt > headEnd) {
    fail('playgama-bridge.js and inline init must be in <head>');
}
if (bodyAt < 0 || bundleAt < bodyAt) fail('classic game bundle must be inside <body>');

// Inline init must not build URLs (Playgama moves it under __patch__/).
const inlineMatch = html.match(/<script>([\s\S]*?bridge\.initialize[\s\S]*?)<\/script>/i);
if (inlineMatch) {
    const inline = inlineMatch[1];
    if (/document\.currentScript|createElement\s*\(\s*['"]script['"]\s*\)|\.src\s*=/.test(inline)) {
        fail('inline bridge init must not build URLs or inject scripts');
    }
}

const configPath = path.join(dist, 'playgama-bridge-config.json');
if (!fs.existsSync(configPath)) fail('playgama-bridge-config.json missing');
if (!fs.existsSync(path.join(dist, 'playgama-bridge.js'))) fail('playgama-bridge.js missing');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
if (config.forciblySetPlatformId !== undefined) fail('forciblySetPlatformId must not be set');
if (config.sendAnalyticsEvents === false) fail('sendAnalyticsEvents:false is not allowed');
if (config.advertisement?.minimumDelayBetweenInterstitial !== 60) {
    fail('advertisement.minimumDelayBetweenInterstitial must be 60');
}

const absRefs = [...html.matchAll(/(?:src|href)=["'](\/[^"']+)["']/gi)].map((m) => m[1]);
if (absRefs.length) fail(`absolute path refs: ${absRefs.join(', ')}`);

const relRefs = [...html.matchAll(/(?:src|href)=["'](\.\/[^"']+)["']/gi)].map((m) => m[1]);
for (const ref of relRefs) {
    const target = path.join(dist, ref.replace(/^\.\//, ''));
    if (!fs.existsSync(target)) fail(`missing referenced file ${ref}`);
}

const forbidden = /admob|console\.debug\s*\(|play\.google\.com|apps\.apple\.com|more games/i;
for (const file of walk(dist)) {
    if (!/\.(js|html|css|json|txt)$/i.test(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (forbidden.test(text) && !file.includes('playgama-bridge.js')) {
        fail(`forbidden content in ${path.relative(dist, file)}`);
    }
}

// Zip size gate is enforced by scripts/zip.mjs (< 5 MB) after verify passes.
const levelsDir = path.join(dist, 'levels');
if (!fs.existsSync(path.join(levelsDir, 'catalog.json'))) fail('levels/catalog.json missing');

console.log('DIST CHECK OK');

function walk(dir) {
    const out = [];
    for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        if (fs.statSync(full).isDirectory()) out.push(...walk(full));
        else out.push(full);
    }
    return out;
}
