// node --test 'build/test/*.test.mjs' – GeoJSON mapping of the component: templates, filters, categories, features → markers
import { test } from 'node:test';
import assert from 'node:assert/strict';
import p from './pure.mjs';

test('template: property name, placeholders escaped, {{raw}} only in HTML, dotted paths, missing → empty', () => {
    const props = { name: 'Café <Kaffee> & Co', street: 'Hauptstr. 1', html: '<em>neu</em>', addr: { city: 'Köln' }, n: 0 };
    assert.equal(p.vmRenderTemplate('name', props), 'Café &lt;Kaffee&gt; &amp; Co');
    assert.equal(p.vmRenderTemplate('name', props, false), 'Café <Kaffee> & Co');
    assert.equal(p.vmRenderTemplate('{name}<br>{street}', props), 'Café &lt;Kaffee&gt; &amp; Co<br>Hauptstr. 1');
    assert.equal(p.vmRenderTemplate('{{html}} / {html}', props), '<em>neu</em> / &lt;em&gt;neu&lt;/em&gt;');
    assert.equal(p.vmRenderTemplate('{{html}}', props, false), '<em>neu</em>');
    assert.equal(p.vmRenderTemplate('{addr.city} {missing} {n}', props), 'Köln  0');
    assert.equal(p.vmRenderTemplate('{ name }', { name: '"q"' }), '&quot;q&quot;');
    assert.equal(p.vmRenderTemplate('addr', props), '');            // objects are not printed
    assert.equal(p.vmRenderTemplate('{__proto__}', props), '');
});

test('filter: equals, one of, negation, booleans and numbers as strings', () => {
    const props = { type: 'shop', open: true, level: 2, tags: { wifi: 'yes' } };
    assert.equal(p.vmFeatureMatches(props, null), true);
    assert.equal(p.vmFeatureMatches(props, { type: 'shop' }), true);
    assert.equal(p.vmFeatureMatches(props, { type: 'cafe' }), false);
    assert.equal(p.vmFeatureMatches(props, { type: ['cafe', 'shop'] }), true);
    assert.equal(p.vmFeatureMatches(props, { '!type': ['cafe', 'shop'] }), false);
    assert.equal(p.vmFeatureMatches(props, { '!hidden': true }), true);
    assert.equal(p.vmFeatureMatches(props, { open: true, level: '2' }), true);
    assert.equal(p.vmFeatureMatches(props, { open: 'true' }), true);
    assert.equal(p.vmFeatureMatches(props, { 'tags.wifi': 'yes' }), true);
    assert.equal(p.vmFeatureMatches(props, { type: 'shop', level: 3 }), false);   // all keys must match
});

test('categories: exact rule, "*" default, none', () => {
    const cats = { shop: { color: '#c00' }, '*': { color: '#999' } };
    assert.deepEqual(p.vmResolveCategory('shop', cats), { color: '#c00' });
    assert.deepEqual(p.vmResolveCategory('food', cats), { color: '#999' });
    assert.deepEqual(p.vmResolveCategory('', cats), { color: '#999' });
    assert.equal(p.vmResolveCategory('shop', null), null);
    assert.equal(p.vmResolveCategory('food', { shop: {} }), null);
});

const fc = {
    type: 'FeatureCollection',
    features: [
        { type: 'Feature', id: 7, properties: { name: 'A <b>', type: 'shop', web: 'https://a.example' }, geometry: { type: 'Point', coordinates: [6.7, 51.4] } },
        { type: 'Feature', properties: { name: 'B', type: 'cafe' }, geometry: { type: 'MultiPoint', coordinates: [[6.8, 51.5], [6.9, 51.6]] } },
        { type: 'Feature', properties: { name: 'Area' }, geometry: { type: 'Polygon', coordinates: [[[6, 51], [7, 51], [7, 52], [6, 51]]] } },
        { type: 'Feature', properties: { label: 'Region', vm_label: 1 }, geometry: { type: 'Point', coordinates: [6.5, 51.5] } },
        { type: 'Feature', properties: {}, geometry: null },
    ],
};

test('features → markers: mapping, MultiPoint, labels and polygons skipped, ids, filter', () => {
    const mapping = { title: 'name', popup: '<strong>{name}</strong>', url: 'web', category: 'type', icon: 'type' };
    const ms = p.vmGeoJsonToMarkers(fc, { mapping, source: 'geo1' });
    assert.equal(ms.length, 3);
    assert.deepEqual(ms.map((m) => m.id), ['geo1:7', 'geo1:1.0', 'geo1:1.1']);
    assert.equal(ms[0].title, 'A <b>');                         // plain text, escaped later
    assert.equal(ms[0].popup, '<strong>A &lt;b&gt;</strong>');  // HTML template, escaped placeholder
    assert.equal(ms[0].url, 'https://a.example');
    assert.equal(ms[0].category, 'shop');
    assert.equal(ms[1].lng, 6.8);
    assert.equal(ms[2].lat, 51.6);
    assert.equal('color' in ms[0], false);                      // empty mapped values are dropped
    const shops = p.vmGeoJsonToMarkers(fc, { mapping, filter: { type: 'shop' } });
    assert.equal(shops.length, 1);
    // they pass the normal marker pipeline
    const n = p.vmNormalizeMarker(ms[0], 0);
    assert.equal(n.category, 'shop');
    assert.equal(n.source, 'geo1');
});

test('features → markers without mapping (legacy): name, simplestyle colour/symbol, property table', () => {
    const data = { type: 'Feature', properties: { name: 'X', 'marker-color': '#123456', 'marker-symbol': 'cafe', note: '<i>' }, geometry: { type: 'Point', coordinates: [1, 2] } };
    const [m] = p.vmGeoJsonToMarkers(data);
    assert.equal(m.title, 'X');
    assert.equal(m.color, '#123456');
    assert.equal(m.icon, 'cafe');
    assert.match(m.popup, /<th scope="row">note<\/th><td>&lt;i&gt;<\/td>/);
    assert.doesNotMatch(m.popup, /marker-color/);
    const [m2] = p.vmGeoJsonToMarkers(data, { popupProp: 'note' });
    assert.equal(m2.popup, '<i>');                               // geojson-popup: HTML of the editor
});

test('data URLs: same origin direct, other hosts through the proxy', () => {
    const proxy = (u) => '/index.php?rex-api-call=proxy&source=maps&url=' + encodeURIComponent(u);
    const origin = 'https://site.example';
    assert.equal(p.vmResolveDataUrl('/media/a.geojson', origin, proxy), '/media/a.geojson');
    assert.equal(p.vmResolveDataUrl('data/a.json', origin, proxy), 'data/a.json');
    assert.equal(p.vmResolveDataUrl('https://site.example/x.json', origin, proxy), 'https://site.example/x.json');
    assert.equal(p.vmResolveDataUrl('https://other.example/x.json', origin, proxy), proxy('https://other.example/x.json'));
    assert.equal(p.vmResolveDataUrl('//other.example/x.json', origin, proxy), proxy('https://other.example/x.json'));
    assert.equal(p.vmResolveDataUrl('', origin, proxy), '');
});

test('marker links: script and data URLs are dropped', () => {
    assert.equal(p.vmNormalizeMarker({ lat: 1, lng: 1, url: 'javascript:alert(1)' }, 0).url, '');
    assert.equal(p.vmNormalizeMarker({ lat: 1, lng: 1, url: ' JavaScript:x' }, 0).url, '');
    assert.equal(p.vmNormalizeMarker({ lat: 1, lng: 1, url: 'data:text/html,x' }, 0).url, '');
    assert.equal(p.vmNormalizeMarker({ lat: 1, lng: 1, url: 'https://a.example/' }, 0).url, 'https://a.example/');
    assert.equal(p.vmNormalizeMarker({ lat: 1, lng: 1, url: '/kontakt' }, 0).url, '/kontakt');
});
