/**
 * Generate Playgama store covers with original sky-tower art (Chromium screenshot).
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'store', 'covers');
fs.mkdirSync(outDir, { recursive: true });

const sizes = [
    { name: 'square-800.png', w: 800, h: 800 },
    { name: 'portrait-1080x1920.png', w: 1080, h: 1920 },
    { name: 'landscape-1920x1080.png', w: 1920, h: 1080 },
];

function coverHtml(w, h) {
    return `<!doctype html>
<html><head><meta charset="utf-8"/>
<style>
  html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;
    font-family:"Segoe UI",system-ui,sans-serif;background:#1a2740;}
  .stage{position:relative;width:100%;height:100%;
    background:linear-gradient(180deg,#1a2740 0%,#3d2a4a 45%,#c4784a 78%,#2d4a3e 100%);}
  .stars{position:absolute;inset:0;opacity:.55;
    background-image:radial-gradient(2px 2px at 20% 30%,#e8f0ff 40%,transparent 41%),
      radial-gradient(1.5px 1.5px at 70% 18%,#e8f0ff 40%,transparent 41%),
      radial-gradient(2px 2px at 40% 12%,#e8f0ff 40%,transparent 41%),
      radial-gradient(1px 1px at 85% 40%,#e8f0ff 40%,transparent 41%);}
  .isle{position:absolute;left:50%;bottom:${Math.round(h * 0.14)}px;transform:translateX(-50%);
    width:${Math.round(w * 0.55)}px;height:${Math.round(h * 0.06)}px;border-radius:50%;
    background:#2d4a3e;box-shadow:0 0 0 ${Math.round(h * 0.012)}px #3d6b52 inset;}
  .tower{position:absolute;left:50%;bottom:${Math.round(h * 0.18)}px;transform:translateX(-50%);
    display:flex;flex-direction:column-reverse;align-items:center;gap:${Math.max(4, Math.round(h * 0.006))}px;}
  .slab{border-radius:4px;box-shadow:0 0 12px rgba(110,200,255,.55), inset 0 0 10px rgba(255,255,255,.35);}
  .brand{position:absolute;left:0;right:0;top:${Math.round(h * 0.12)}px;text-align:center;
    color:#f2e8d5;text-shadow:0 4px 24px rgba(0,0,0,.45);}
  .brand h1{margin:0;font-size:${Math.round(Math.min(w, h) * 0.11)}px;font-weight:800;letter-spacing:.02em;}
  .brand p{margin:${Math.round(h * 0.01)}px 0 0;font-size:${Math.round(Math.min(w, h) * 0.035)}px;color:#9eb6d4;}
</style></head><body><div class="stage"><div class="stars"></div>
  <div class="brand"><h1>Stackrise</h1><p>Sky Tower</p></div>
  <div class="tower" id="t"></div><div class="isle"></div>
</div>
<script>
  const hues=['#6ec8ff','#7ad6c4','#a8e07a','#f0c85a','#f08a5a','#e06aa8','#9a7dff','#6a9bff'];
  const t=document.getElementById('t');
  const n=${h > w ? 9 : 6};
  for(let i=0;i<n;i++){
    const s=document.createElement('div');
    s.className='slab';
    const w0=${Math.round(w * 0.28)}-i*${Math.max(4, Math.round(w * 0.012))};
    s.style.width=Math.max(${Math.round(w * 0.12)},w0)+'px';
    s.style.height='${Math.max(14, Math.round(h * 0.018))}px';
    s.style.background=hues[i%hues.length];
    t.appendChild(s);
  }
</script></body></html>`;
}

const browser = await chromium.launch();
for (const size of sizes) {
    const page = await browser.newPage({
        viewport: { width: size.w, height: size.h },
        deviceScaleFactor: 1,
    });
    await page.setContent(coverHtml(size.w, size.h), { waitUntil: 'load' });
    const out = path.join(outDir, size.name);
    await page.screenshot({ path: out, type: 'png' });
    await page.close();
    console.log('wrote', out);
}
await browser.close();
console.log('covers OK');
