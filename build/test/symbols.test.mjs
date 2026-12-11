// node --test 'build/test/*.test.mjs' – marker symbols: icon kinds, symbol spec (marker > category), SVG, bundled icon files
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import p from './pure.mjs';

const pal = { accent: '#1f6390', ring: '#ffffff' };

test('icon kinds: bundled name, URL, short text, nothing', () => {
    assert.equal(p.vmIconKind('shop'), 'name');
    assert.equal(p.vmIconKind('/media/pin.svg'), 'url');
    assert.equal(p.vmIconKind('https://x.example/a.png'), 'url');
    assert.equal(p.vmIconKind('assets/addons/x/icon.svg'), 'url');
    assert.equal(p.vmIconKind('A'), 'text');
    assert.equal(p.vmIconKind('☕'), 'text');
    assert.equal(p.vmIconKind('restaurant'), '');
    assert.equal(p.vmIconKind(''), '');
});

test('symbol spec: defaults, marker fields win over the category, colours validated, size', () => {
    const d = p.vmSymbolSpec({}, null);
    assert.deepEqual([d.shape, d.fill, d.stroke, d.icon, d.w, d.h, d.anchor], ['pin', '', '', '', 26, 36, 'bottom']);
    const cat = { color: '#c00', icon: 'shop', shape: 'circle', size: 40 };
    const s = p.vmSymbolSpec({ color: '#00f', category: 'shop' }, cat);
    assert.equal(s.fill, '#00f');
    assert.equal(s.icon, 'shop');
    assert.equal(s.shape, 'circle');
    assert.equal(s.anchor, 'center');
    assert.equal(s.h, 40);
    assert.equal(s.w, 40);
    assert.equal(p.vmSymbolSpec({ color: 'url(x)', stroke: 'red' }).fill, '');
    assert.equal(p.vmSymbolSpec({ stroke: 'red' }).stroke, 'red');
    assert.equal(p.vmSymbolSpec({ shape: 'hexagon' }).shape, 'pin');
    assert.equal(p.vmSymbolSpec({ icon: 'unknown words' }).icon, '');
    assert.equal(p.vmSymbolSpec({ size: 500 }).h, 96);
});

test('symbol spec: legacy icon URL = the image alone with [w, h] and anchor', () => {
    const s = p.vmSymbolSpec({ icon: '/media/logo.png', size: [40, 20], anchor: 'center' });
    assert.deepEqual([s.shape, s.w, s.h, s.anchor], ['none', 40, 20, 'center']);
    const pinned = p.vmSymbolSpec({ icon: '/media/logo.svg', shape: 'pin' });
    assert.equal(pinned.shape, 'pin');
    assert.equal(pinned.anchor, 'bottom');
});

test('symbol colours: palette fallbacks and a readable icon colour', () => {
    const c = p.vmSymbolColors(p.vmSymbolSpec({}), pal);
    assert.equal(c.fill, pal.accent);
    assert.equal(c.stroke, pal.ring);
    assert.equal(c.iconColor, p.vmReadableOn(pal.accent));
    assert.equal(p.vmSymbolColors(p.vmSymbolSpec({ color: '#ffee00' }), pal).iconColor, p.vmReadableOn('#ffee00'));
    assert.equal(p.vmSymbolColors(p.vmSymbolSpec({ color: '#ffee00', icon_color: '#123' }), pal).iconColor, '#123');
});

test('symbol SVG: escaped, count replaces the icon, URL resolver', () => {
    const svg = p.vmSymbolSvg(p.vmSymbolSpec({ icon: 'cafe', color: '#c00' }), pal);
    assert.match(svg, /^<svg class="vm-symbol" viewBox="0 0 26 36" width="26" height="36" aria-hidden="true" focusable="false">/);
    assert.match(svg, /fill="#c00"/);
    assert.equal((svg.match(/<path/g) || []).length, 1 + p.VM_PIN_ICONS.cafe.length);
    const stack = p.vmSymbolSvg(p.vmSymbolSpec({ icon: 'cafe' }), pal, 12);
    assert.match(stack, />12<\/text>/);
    assert.doesNotMatch(stack, /stroke-linecap/);
    const text = p.vmSymbolSvg(p.vmSymbolSpec({ icon: '<' }), pal);
    assert.match(text, />&lt;<\/text>/);
    const url = p.vmSymbolSvg(p.vmSymbolSpec({ icon: 'https://x.example/a".svg', shape: 'circle' }), pal, 1, (u) => '/proxy?u=' + encodeURIComponent(u));
    assert.match(url, /href="\/proxy\?u=https%3A%2F%2Fx.example%2Fa%22.svg"/);
});

test('bundled icons: every icon has an SVG file with the same paths (and no file without icon)', () => {
    const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../../assets/icons/pins');
    const files = readdirSync(dir).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4)).sort();
    assert.deepEqual(files, Object.keys(p.VM_PIN_ICONS).sort());
    assert.ok(files.length >= 20);
    for (const [name, paths] of Object.entries(p.VM_PIN_ICONS)) {
        const svg = readFileSync(resolve(dir, name + '.svg'), 'utf8');
        const inFile = [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
        assert.deepEqual(inFile, paths, name);
        assert.match(svg, /stroke="currentColor"/);
    }
    for (const shape of Object.values(p.VM_PIN_SHAPES)) assert.equal(shape.icon.length, 3);
});

test('symbol colours: the icon alone (shape none) takes the fill colour', () => {
    const spec = p.vmSymbolSpec({ icon: '/media/flag.svg' });
    assert.equal(spec.shape, 'none');
    assert.equal(p.vmSymbolColors(spec, pal).iconColor, pal.accent);
    assert.equal(p.vmSymbolColors(p.vmSymbolSpec({ icon: '/media/flag.svg', color: '#c00' }), pal).iconColor, '#c00');
});
