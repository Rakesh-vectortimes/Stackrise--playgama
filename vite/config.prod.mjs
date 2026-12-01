import playgamaBridge from '@playgama/bridge/vite';
import { defineConfig } from 'vite';

const phasermsg = () => {
    return {
        name: 'phasermsg',
        buildStart() {
            process.stdout.write(`Building for production...\n`);
        },
        buildEnd() {
            const line = "---------------------------------------------------------";
            const msg = `❤️❤️❤️ Tell us about your game! - games@phaser.io ❤️❤️❤️`;
            process.stdout.write(`${line}\n${msg}\n${line}\n`);
            process.stdout.write(`✨ Done ✨\n`);
        }
    }
}

/**
 * Rewrite Vite's module entry into a classic <script src="./assets/...">.
 * Required order in dist/index.html:
 *   head: playgama-bridge.js → inline initialize/game_ready
 *   body end: classic game bundle (no type=module / crossorigin / modulepreload)
 */
const classicScripts = () => {
    return {
        name: 'classic-scripts',
        enforce: 'post',
        transformIndexHtml: {
            order: 'post',
            handler(html) {
                html = html.replace(/<link\b[^>]*\brel=["']modulepreload["'][^>]*>\s*/gi, '');

                const inlineScripts = [];
                const externalSrcs = [];
                html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (full, attrs, body) => {
                    const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
                    if (!srcMatch) {
                        inlineScripts.push(full);
                        return '';
                    }
                    let src = srcMatch[1];
                    // Drop Vite-dev absolute module paths if any leak through.
                    if (src.startsWith('/')) src = `.${src}`;
                    externalSrcs.push(src);
                    return '';
                });

                const unique = [...new Set(externalSrcs)];
                const bridge = unique.filter((src) => /playgama-bridge\.js/i.test(src));
                const game = unique.filter((src) => !/playgama-bridge\.js/i.test(src));

                const tag = (src) => `<script src="${src}"></script>`;
                const bridgeTags = bridge.map(tag).join('\n    ');
                const inlineTags = inlineScripts.join('\n    ');
                const gameTags = game.map(tag).join('\n    ');

                // Insert Bridge + inline init just before </head>.
                const headInject = [bridgeTags, inlineTags].filter(Boolean).join('\n    ');
                if (headInject) {
                    html = html.replace(/<\/head>/i, `    ${headInject}\n</head>`);
                }
                if (gameTags) {
                    html = html.replace(/<\/body>/i, `    ${gameTags}\n</body>`);
                }

                // Final scrub — Playgama's checker rejects these attributes.
                html = html
                    .replace(/\s+type=["']module["']/gi, '')
                    .replace(/\s+crossorigin(?:=["'][^"']*["'])?/gi, '');

                return html;
            },
        },
    };
};

export default defineConfig({
    base: './',
    logLevel: 'warning',
    build: {
        modulePreload: false,
        cssCodeSplit: false,
        assetsInlineLimit: 0,
        rollupOptions: {
            output: {
                format: 'iife',
                name: 'StackriseSkyTower',
                inlineDynamicImports: true,
                entryFileNames: 'assets/[name]-[hash].js',
                chunkFileNames: 'assets/[name]-[hash].js',
                assetFileNames: 'assets/[name]-[hash][extname]',
            }
        },
        minify: 'terser',
        terserOptions: {
            compress: {
                passes: 2
            },
            mangle: true,
            format: {
                comments: false
            }
        }
    },
    server: {
        port: 8080
    },
    plugins: [
        playgamaBridge({ mode: 'local' }),
        classicScripts(),
        phasermsg()
    ]
});
