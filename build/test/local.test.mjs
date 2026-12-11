import { test } from 'node:test';
import assert from 'node:assert/strict';
import pure from './pure.mjs';

const { vmParseLocalStyle, vmDarkStyleFor, vmProtomapsFlavor } = pure;

test('local map styles: archive name or same-origin path, optional flavour', () => {
    assert.deepEqual(vmParseLocalStyle('local:duisburg'), { archive: 'duisburg', flavor: 'light' });
    assert.deepEqual(vmParseLocalStyle('local:nrw-2026:dark'), { archive: 'nrw-2026', flavor: 'dark' });
    assert.deepEqual(vmParseLocalStyle('local:/media/de.pmtiles:grayscale'), { archive: '/media/de.pmtiles', flavor: 'grayscale' });
    assert.deepEqual(vmParseLocalStyle('local:x:unknown'), { archive: 'x', flavor: 'light' });
    assert.equal(vmParseLocalStyle('liberty'), null);
    assert.equal(vmParseLocalStyle('local:'), null);
    assert.equal(vmParseLocalStyle('local:Upper'), null);
    assert.equal(vmParseLocalStyle('local:/media/x.json'), null);
    assert.equal(vmParseLocalStyle('local://evil.example/x.pmtiles'), null, 'no protocol-relative hosts');
});

test('dark counterpart of local styles', () => {
    assert.equal(vmDarkStyleFor('local:duisburg'), 'local:duisburg:dark');
    assert.equal(vmDarkStyleFor('local:duisburg:white'), 'local:duisburg:dark');
    assert.equal(vmDarkStyleFor('local:duisburg:black'), 'local:duisburg:black');
    assert.equal(vmDarkStyleFor('local:/media/a.pmtiles'), 'local:/media/a.pmtiles:dark');
    assert.equal(vmDarkStyleFor('liberty'), 'dark');
});

test('theme colours become a Protomaps flavour', () => {
    const base = { background: '#ccc', earth: '#eee', water: '#00f', highway: '#fff', major: '#fff', landcover: { farmland: '#0f0', forest: '#060' } };
    const f = vmProtomapsFlavor(base, { land: '#f4ead6', water: '#a8c8e0', road_major: '#e0a048', farmland: '#cfe8a0', green: '#9abf6a', road_casing: '#111', customize_outlines: false });
    assert.equal(f.background, '#f4ead6');
    assert.equal(f.earth, '#f4ead6');
    assert.equal(f.water, '#a8c8e0');
    assert.equal(f.highway, '#e0a048');
    assert.equal(f.landcover.farmland, '#cfe8a0');
    assert.equal(f.landcover.forest, '#9abf6a');
    assert.equal(f.major_casing_late, undefined, 'casings untouched without customize_outlines');
    assert.equal(base.landcover.farmland, '#0f0', 'the base flavour is not changed');
    assert.deepEqual(vmProtomapsFlavor(base, null), base);
});
