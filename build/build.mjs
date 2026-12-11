/**
 * Build script of the REDAXO addon maps
 *
 *   npm run build   – minify the own assets (assets/build/*.js|css → *.min.*)
 *   npm run vendor  – copy MapLibre GL and PMTiles from node_modules to assets/maplibre, write VERSION.txt
 *   npm run check   – fail if a .min file is stale or assets/maplibre/VERSION.txt does not match package.json
 *   npm run watch   – rebuild on changes
 *
 * Update MapLibre: bump the version in package.json, npm install, npm run vendor, test, commit.
 */
import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const addonRoot = resolve(__dirname, '..');
const assetsDir = resolve(addonRoot, 'assets');
const nodeModulesDir = resolve(__dirname, 'node_modules');

const isWatch  = process.argv.includes('--watch');
const isVendor = process.argv.includes('--vendor') || process.argv.includes('--update-vendor');
const isCheck  = process.argv.includes('--check');

// ---------------------------------------------------------------------------
// Eigene Assets: Source liegt in assets/build/, Output als *.min.{js,css}
// ---------------------------------------------------------------------------

const ownJsFiles = [
    'build/vectormaps.js',          // loader (classic script) – imports vectormaps.module.js
    'build/vectormaps.module.js',   // the component (ES module, imports MapLibre 6)
    'build/theme-editor.js',
    'build/regions-editor.js',
    'build/playground.js',
    'build/profile-builder.js',
];

const ownCssFiles = [
    'build/vectormaps.css',
    'build/theme-editor.css',
    'build/regions-editor.css',
    'build/playground.css',
    'build/profile-builder.css',
];

/**
 * Gibt den Pfad der minifizierten Version zurück.
 * assets/build/vectormaps.js → assets/build/vectormaps.min.js
 */
function minPath(rel) {
    return resolve(assetsDir, rel).replace(/\.(js|css)$/, '.min.$1');
}

async function buildOwnAssets() {
    console.log('\n📦 Eigene Assets minifizieren…\n');

    for (const file of ownJsFiles) {
        const src = resolve(assetsDir, file);
        if (!existsSync(src)) {
            console.warn(`  ⚠ Nicht gefunden: ${file}`);
            continue;
        }
        await esbuild.build({
            entryPoints: [src],
            outfile: minPath(file),
            bundle: false,
            minify: true,
            target: ['es2020'],
            sourcemap: false,
        });
        console.log(`  ✓ ${file} → ${file.replace(/\.js$/, '.min.js')}`);
    }

    for (const file of ownCssFiles) {
        const src = resolve(assetsDir, file);
        if (!existsSync(src)) {
            console.warn(`  ⚠ Nicht gefunden: ${file}`);
            continue;
        }
        await esbuild.build({
            entryPoints: [src],
            outfile: minPath(file),
            bundle: false,
            minify: true,
            sourcemap: false,
        });
        console.log(`  ✓ ${file} → ${file.replace(/\.css$/, '.min.css')}`);
    }
}

// ---------------------------------------------------------------------------
// Vendor-Update: dist-Dateien aus node_modules nach assets/maplibre/ kopieren
// ---------------------------------------------------------------------------

/**
 * Vendor-Dateien die aus node_modules nach assets/maplibre/ kopiert werden.
 * [npm-Paket/Pfad, Zieldateiname, minifizieren?]
 */
const vendorFiles = [
    // MapLibre 6: nur noch ES-Module (Haupt- und Worker-Datei, schon minifiziert). Abgelegt als .js, weil viele
    // Server .mjs ohne JavaScript-MIME-Typ ausliefern; den Worker setzt vectormaps.module.js per setWorkerUrl()
    ['maplibre-gl/dist/maplibre-gl.mjs',        'maplibre-gl.js',        false],
    ['maplibre-gl/dist/maplibre-gl-worker.mjs', 'maplibre-gl-worker.js', false],
    ['maplibre-gl/dist/maplibre-gl.css',        'maplibre-gl.css',        true],
    ['pmtiles/dist/pmtiles.js',                 'pmtiles.js',             true],
];

function removeSourceMapReference(file) {
    const content = readFileSync(file, 'utf8');
    const cleaned = content.replace(/\n?\/\/[#@]\s*sourceMappingURL=.*?(?:\r?\n|$)/g, '\n');

    if (cleaned !== content) {
        writeFileSync(file, cleaned);
    }
}

async function updateVendor() {
    console.log('\n🔄 Vendor-Assets aktualisieren…\n');

    const maplibreDir = resolve(assetsDir, 'maplibre');
    mkdirSync(maplibreDir, { recursive: true });

    for (const [srcRel, destName, minify] of vendorFiles) {
        const src  = resolve(nodeModulesDir, srcRel);
        const dest = resolve(maplibreDir, destName);

        if (!existsSync(src)) {
            console.warn(`  ⚠ Nicht gefunden: ${srcRel}`);
            console.warn('    → "npm install" im build/ Verzeichnis ausführen');
            continue;
        }

        if (minify) {
            await esbuild.build({
                entryPoints: [src],
                outfile: dest,
                bundle: false,
                minify: true,
                allowOverwrite: true,
            });
        } else {
            copyFileSync(src, dest);
        }

        removeSourceMapReference(dest);

        console.log(`  ✓ ${srcRel} → assets/maplibre/${destName}`);
    }
    writeFileSync(resolve(maplibreDir, 'VERSION.txt'), vendorVersions());
    console.log('  ✓ assets/maplibre/VERSION.txt');
}

/** Versions of the vendored packages as pinned in package.json */
function vendorVersions() {
    const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8'));
    return ['maplibre-gl', 'pmtiles'].map((name) => `${name} ${pkg.devDependencies[name]}`).join('\n') + '\n';
}

/** --check: minified files must match a fresh build, VERSION.txt must match package.json */
async function check() {
    let failed = false;
    for (const file of [...ownJsFiles, ...ownCssFiles]) {
        const src = resolve(assetsDir, file);
        const isJs = file.endsWith('.js');
        const result = await esbuild.build({
            entryPoints: [src], write: false, bundle: false, minify: true, sourcemap: false,
            target: isJs ? ['es2020'] : undefined, logLevel: 'silent',
        });
        const fresh = result.outputFiles[0].text;
        const current = existsSync(minPath(file)) ? readFileSync(minPath(file), 'utf8') : '';
        if (fresh !== current) {
            console.error(`  ✗ stale: ${file.replace(/\.(js|css)$/, '.min.$1')} – run npm run build`);
            failed = true;
        }
    }
    const versionFile = resolve(assetsDir, 'maplibre/VERSION.txt');
    const current = existsSync(versionFile) ? readFileSync(versionFile, 'utf8') : '';
    if (current !== vendorVersions()) {
        console.error('  ✗ assets/maplibre/VERSION.txt does not match build/package.json – run npm run vendor');
        failed = true;
    }
    if (failed) process.exit(1);
    console.log('✅ Assets are up to date.');
}

// ---------------------------------------------------------------------------
// Watch-Modus
// ---------------------------------------------------------------------------

async function watch() {
    console.log('\n👀 Watch-Modus gestartet (Ctrl+C zum Beenden)…\n');

    const contexts = [];

    for (const file of [...ownJsFiles, ...ownCssFiles]) {
        const src = resolve(assetsDir, file);
        if (!existsSync(src)) continue;

        const isJs = file.endsWith('.js');
        const ctx  = await esbuild.context({
            entryPoints: [src],
            outfile: minPath(file),
            bundle: false,
            minify: true,
            sourcemap: true,   // Source Maps nur im Watch/Dev-Modus
            target: isJs ? ['es2020'] : undefined,
        });

        await ctx.watch();
        console.log(`  👁 ${file}`);
        contexts.push(ctx);
    }

    process.on('SIGINT', async () => {
        for (const ctx of contexts) await ctx.dispose();
        console.log('\nBuild-Watch beendet.');
        process.exit(0);
    });
}

// ---------------------------------------------------------------------------
// Hauptprogramm
// ---------------------------------------------------------------------------

if (isCheck) {
    await check();
} else if (isWatch) {
    await watch();
} else {
    if (isVendor) {
        await updateVendor();
    }
    await buildOwnAssets();
    console.log('\n✅ Build abgeschlossen.\n');
}
