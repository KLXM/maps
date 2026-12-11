// node --test build/test – filter/search, distance sorting, export formats, text alternative mode
import { test } from 'node:test';
import assert from 'node:assert/strict';
import p from './pure.mjs';

const marker = (fields, i = 0) => p.vmNormalizeMarker(Object.assign({ lat: 51.43, lng: 6.77 }, fields), i);

test('fold text: case, accents, whitespace', () => {
    assert.equal(p.vmFoldText('  Café  MÜLLER '), 'cafe muller');
    assert.equal(p.vmFoldText(null), '');
});

test('search: all words, any field, accents ignored', () => {
    const m = marker({ title: 'Bäckerei Müller', address: 'Hauptstraße 1, Duisburg', category: 'shop', popup: '<p>Frische Brötchen</p>' });
    assert.equal(p.vmMarkerMatches(m, ''), true);
    assert.equal(p.vmMarkerMatches(m, '   '), true);
    assert.equal(p.vmMarkerMatches(m, 'backerei'), true);
    assert.equal(p.vmMarkerMatches(m, 'muller duisburg'), true);
    assert.equal(p.vmMarkerMatches(m, 'brotchen'), true);
    assert.equal(p.vmMarkerMatches(m, 'shop'), true);
    assert.equal(p.vmMarkerMatches(m, 'Geschäfte', 'Geschäfte'), true);
    assert.equal(p.vmMarkerMatches(m, 'muller essen'), false);
    // HTML tags of the popup are not searchable text
    assert.equal(p.vmMarkerMatches(m, '<p>'), false);
});

test('distance sorting: nearest first, stable for equal distances', () => {
    const origin = { lat: 51.43, lng: 6.77 };
    const far = marker({ lat: 52.52, lng: 13.40, title: 'Berlin' }, 0);
    const near = marker({ lat: 51.44, lng: 6.77, title: 'Near' }, 1);
    const a = marker({ lat: 51.43, lng: 6.78, title: 'A' }, 2);
    const b = marker({ lat: 51.43, lng: 6.78, title: 'B' }, 3);
    const sorted = p.vmSortByDistance([far, near, a, b], origin);
    assert.deepEqual(sorted.map((s) => s.marker.title), ['A', 'B', 'Near', 'Berlin']);
    assert.ok(Math.abs(sorted[2].meters - 1112) < 5);
    assert.deepEqual(p.vmSortByDistance([], origin), []);
});

test('distance format: metres, one decimal below 10 km, whole km above', () => {
    assert.equal(p.vmFormatDistance(0, 'de'), '0 m');
    assert.equal(p.vmFormatDistance(347, 'de'), '350 m');
    assert.equal(p.vmFormatDistance(1234, 'de'), '1,2 km');
    assert.equal(p.vmFormatDistance(1234, 'en'), '1.2 km');
    assert.equal(p.vmFormatDistance(12600, 'de'), '13 km');
    assert.equal(p.vmFormatDistance(-5, 'de'), '0 m');
});

test('coordinates as text', () => {
    assert.equal(p.vmFormatCoords(51.434, 6.7625), '51.43400, 6.76250');
});

test('export formats: bare attribute = png, unknown dropped, false = none', () => {
    assert.deepEqual(p.vmParseExportFormats(null), []);
    assert.deepEqual(p.vmParseExportFormats('false'), []);
    assert.deepEqual(p.vmParseExportFormats(''), ['png']);
    assert.deepEqual(p.vmParseExportFormats('PNG, png'), ['png']);
    assert.deepEqual(p.vmParseExportFormats('pdf svg'), []);
});

test('text alternative mode: default sr, off with marker list unless set', () => {
    assert.equal(p.vmTextAlternativeMode(null, false), 'sr');
    assert.equal(p.vmTextAlternativeMode(null, true), 'off');
    assert.equal(p.vmTextAlternativeMode('', true), 'sr');
    assert.equal(p.vmTextAlternativeMode('visible', true), 'visible');
    assert.equal(p.vmTextAlternativeMode('off', false), 'off');
    assert.equal(p.vmTextAlternativeMode('false', false), 'off');
});
