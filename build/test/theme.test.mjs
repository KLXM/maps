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
    assert.equal(c.land, '#24242b', 'near-black land is lifted');
    assert.equal(c.water, '#2b5176');
    assert.equal(c.road_major, '#8d8d91');
    assert.equal(c.road_minor, '#59595e');
    assert.equal(c.label, '#d8d8d9');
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
    assert.equal(d.land, '#24272d');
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

test('near-black land is lifted, other colours stay', () => {
    assert.equal(p.vmLiftDarkLand('#14110f'), '#272422');
    assert.equal(p.vmLiftDarkLand('#000000'), '#262626');
    assert.equal(p.vmLiftDarkLand('#24272d'), '#24272d');
    assert.equal(p.vmLiftDarkLand('#f2efe9'), '#f2efe9');
    assert.equal(p.vmLiftDarkLand('rgb(0,0,0)'), 'rgb(0,0,0)');
    assert.ok(p.vmLuminance(p.vmLiftDarkLand('#0b0b0b')) >= 0.018);
});

test('dark land: streets, blocks and the road hierarchy stay visible', () => {
    // land of the default dark variant, of the built-in "dark" and of a dark site design (fluid NativeCSS)
    for (const land of ['#1b1d22', '#16161d', '#14110f', '#000000', '#0b2030']) {
        const c = p.vmDeriveThemeColors({ land });
        const r = (a, b) => p.vmContrastRatio(c[a], c[b]);
        assert.ok(r('road_major', 'land') >= 4.5, land + ' major ' + r('road_major', 'land'));
        assert.ok(r('road_minor', 'land') >= 2, land + ' minor ' + r('road_minor', 'land'));
        assert.ok(r('road_major', 'road_minor') >= 1.8, land + ' major/minor');
        assert.ok(r('road_minor', 'building') >= 1.5, land + ' minor/building ' + r('road_minor', 'building'));
        assert.ok(r('water', 'land') >= 1.6, land + ' water ' + r('water', 'land'));
        assert.ok(r('green', 'land') >= 1.5, land + ' green ' + r('green', 'land'));
        assert.ok(r('label', 'land') >= 4.5 && r('road_label', 'land') >= 4.5, land + ' labels');
    }
});

test('road number shields are recognised', () => {
    const shield = { id: 'highway-shield-non-us', layout: { 'icon-image': 'road_2', 'text-field': '{ref}' } };
    assert.equal(p.vmIsShieldLayer(shield), true);
    assert.equal(p.vmIsShieldLayer({ id: 'x', layout: { 'icon-image': 'a', 'text-field': 'b', 'icon-text-fit': 'both' } }), true);
    assert.equal(p.vmIsShieldLayer({ id: 'x', layout: { 'icon-image': 'a', 'text-field': 'b', 'icon-text-fit': 'none' } }), false);
    assert.equal(p.vmIsShieldLayer({ id: 'poi_r20', layout: { 'icon-image': 'a', 'text-field': 'b' } }), false);
    assert.equal(p.vmIsShieldLayer({ id: 'road_shield_us', layout: { 'text-field': 'b' } }), false);
});

test('dark counterparts of styles and built-in themes', () => {
    assert.equal(p.vmDarkStyleFor('liberty'), 'dark');
    assert.equal(p.vmDarkStyleFor('positron'), 'dark');
    assert.equal(p.vmDarkStyleFor('versatiles-gray'), 'versatiles-gray-dark');
    assert.equal(p.vmDarkStyleFor('basemap-de'), 'basemap-de');
    const builtIns = { dark: { colors: { land: '#16161d' } }, warm: { colors: { land: '#f4ead6', route_line: '#c05820' } } };
    // a built-in light theme keeps its accent (lightened for dark land)
    assert.deepEqual(p.vmDarkBuiltInColors('warm', builtIns), p.vmDarkThemeColors(builtIns.warm.colors));
    assert.equal(p.vmDarkBuiltInColors('warm', builtIns).accent, '#d6926e');
    assert.equal(p.vmDarkBuiltInColors('dark', builtIns), null);
    assert.equal(p.vmDarkBuiltInColors('my-custom', builtIns), null);
});
