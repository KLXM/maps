// node --test build/test – theme colour helpers of the component (mirrored by Klxm\Maps\Theme, see tests/ThemeTest.php)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import p from './pure.mjs';

const KEYS = ['land', 'water', 'green', 'farmland', 'road_major', 'road_minor', 'road_casing', 'rail', 'building',
    'outline', 'label', 'label_halo', 'road_label', 'route_line', 'boundary', 'accent'];

test('key list', () => {
    assert.deepEqual(p.VM_THEME_COLOR_KEYS, KEYS);
});

test('empty input gives the complete default light theme', () => {
    assert.deepEqual(p.vmDeriveThemeColors({}), {
        land: '#f2efe9', water: '#adcfe8', green: '#cddeba', farmland: '#e1e7d4', road_major: '#fdfdfc',
        road_minor: '#f9f8f5', road_casing: '#cbc9c4', rail: '#a6a5a0', building: '#dcd9d4', outline: '#c6c4bf',
        label: '#353533', label_halo: '#f2efe9', road_label: '#51514e', route_line: '#2b7095', boundary: '#9d9b97',
        accent: '#2b7095',
    });
    assert.deepEqual(p.vmDeriveThemeColors(null), p.vmDeriveThemeColors({}));
});

test('given values are kept, accent falls back to route_line, options pass through', () => {
    const c = p.vmDeriveThemeColors({ route_line: '#123456', label: '#333', halo_width: 1.5, customize_outlines: false });
    assert.equal(c.label, '#333');
    assert.equal(c.accent, '#123456');
    assert.equal(c.route_line, '#123456');
    assert.equal(c.road_label, '#504f4e');
    assert.equal(c.halo_width, 1.5);
    assert.equal(c.customize_outlines, false);
});

test('accent wins over route_line for derived keys, route_line stays when given', () => {
    const c = p.vmDeriveThemeColors({ accent: '#c0392b', route_line: '#00ff00' });
    assert.equal(c.accent, '#c0392b');
    assert.equal(c.route_line, '#00ff00');
});

test('dark land derives a dark theme', () => {
    const c = p.vmDeriveThemeColors({ land: '#16161d' });
    assert.equal(c.water, '#1e3650');
    assert.equal(c.label, '#d5d5d6');
    assert.equal(c.accent, '#6cb4e4');
    assert.ok(p.vmContrastRatio(c.label, c.land) >= 4.5, 'labels readable on dark land');
});

test('derived labels are readable on the land colour (4.5:1)', () => {
    for (const land of ['#ffffff', '#f2efe9', '#e0e0e0', '#202020', '#16161d', '#0b2030', '#fff4d6']) {
        const c = p.vmDeriveThemeColors({ land });
        assert.ok(p.vmContrastRatio(c.label, c.land) >= 4.5, land + ': ' + p.vmContrastRatio(c.label, c.land));
    }
});

test('non-hex values pass through, derivation falls back to defaults', () => {
    const c = p.vmDeriveThemeColors({ land: 'rgba(0,0,0,1)', water: ' #0af ' });
    assert.equal(c.land, 'rgba(0,0,0,1)');
    assert.equal(c.water, '#0af');
    assert.equal(c.label_halo, '#f2efe9');
});

test('dark variant: dark land, accent of the light theme lightened', () => {
    const d = p.vmDarkThemeColors({ land: '#f4f1ea', accent: '#c0392b' });
    assert.equal(d.land, '#1b1d22');
    assert.equal(d.accent, '#d67e75');
    assert.equal(d.route_line, '#d67e75');
    assert.ok(p.vmContrastRatio(d.label, d.land) >= 4.5);
    // a dark theme stays as it is
    assert.deepEqual(p.vmDarkThemeColors({ land: '#16161d' }), p.vmDeriveThemeColors({ land: '#16161d' }));
});

test('hex helpers', () => {
    assert.deepEqual(p.vmParseHex('#AbC'), [170, 187, 204]);
    assert.equal(p.vmParseHex('red'), null);
    assert.equal(p.vmMixColor('#000000', '#ffffff', 0.5), '#808080');
    assert.equal(p.vmMixColor('rgb(0,0,0)', '#ffffff', 0.5), 'rgb(0,0,0)');
    assert.equal(p.vmReadableOn('#2b7095'), '#ffffff');
    assert.equal(p.vmReadableOn('#ffd54f'), '#111111');
    assert.ok(Math.abs(p.vmContrastRatio('#000', '#fff') - 21) < 1e-9);
});

test('dark counterparts of styles and built-in themes', () => {
    assert.equal(p.vmDarkStyleFor('liberty'), 'dark');
    assert.equal(p.vmDarkStyleFor('positron'), 'dark');
    assert.equal(p.vmDarkStyleFor('versatiles-gray'), 'versatiles-gray-dark');
    assert.equal(p.vmDarkStyleFor('basemap-de'), 'basemap-de');
    const builtIns = { dark: {}, redaxo: {}, warm: {} };
    assert.equal(p.vmDarkBuiltInTheme('warm', builtIns), 'dark');
    assert.equal(p.vmDarkBuiltInTheme('dark', builtIns), 'dark');
    assert.equal(p.vmDarkBuiltInTheme('my-custom', builtIns), 'my-custom');
});
