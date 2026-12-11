// node --test build/test – marker helpers of the component: normalizing, grouping, spiral, clustering threshold
import { test } from 'node:test';
import assert from 'node:assert/strict';
import p from './pure.mjs';

/** point `meters` north/east of a base point */
const offset = (base, north, east) => ({
    lat: base.lat + north / 111320,
    lng: base.lng + east / (111320 * Math.cos(base.lat * Math.PI / 180)),
});

test('normalize: coordinates, legacy label, colour check, anchor', () => {
    assert.equal(p.vmNormalizeMarker({ lat: 'x', lng: 1 }, 0), null);
    assert.equal(p.vmNormalizeMarker({ lat: 91, lng: 1 }, 0), null);
    const m = p.vmNormalizeMarker({ lat: '51.43', lng: '6.77', label: '<b>Shop</b>', color: 'url(x)', anchor: 'nope' }, 3);
    assert.equal(m.lat, 51.43);
    assert.equal(m.title, 'Shop');
    assert.equal(m.color, '');
    assert.equal(m.anchor, 'bottom');
    assert.equal(m.index, 3);
    const n = p.vmNormalizeMarker({ lat: 1, lng: 2, title: 'A', popup: '<p>B</p>', color: '#c00', size: [40, 'x'] }, 0);
    assert.equal(n.title, 'A');
    assert.equal(n.popup, '<p>B</p>');
    assert.equal(n.color, '#c00');
    assert.deepEqual(n.size, [40, 32]);
});

test('names and popups: escaped title/address, link text', () => {
    const m = p.vmNormalizeMarker({ lat: 1, lng: 2, title: 'A & <B>', address: 'Street 1', url: 'https://example.org/?a=1&b=2' }, 0);
    assert.equal(p.vmMarkerName(m, 'x'), 'A & <B>');
    assert.equal(p.vmMarkerPopupHtml(m, 'Website'),
        '<strong class="vm-popup-title">A &amp; &lt;B&gt;</strong><p class="vm-popup-address">Street 1</p>'
        + '<p class="vm-popup-link"><a href="https://example.org/?a=1&amp;b=2">Website</a></p>');
    const empty = p.vmNormalizeMarker({ lat: 1, lng: 2 }, 4);
    assert.equal(p.vmMarkerName(empty, 'Place 5'), 'Place 5');
    assert.equal(p.vmMarkerName(p.vmNormalizeMarker({ lat: 1, lng: 2, popup: '<h3>Shop</h3><p>Open&nbsp;now</p>' }, 0), ''), 'Shop Open now');
});

test('group identical points, keep others apart', () => {
    const a = { lat: 51.43, lng: 6.77 };
    const pts = [a, { ...a }, offset(a, 100, 0), { ...a }, offset(a, 0, 0.4)];
    assert.deepEqual(p.vmGroupMarkers(pts, 1), [[0, 1, 3, 4], [2]]);
    assert.deepEqual(p.vmGroupMarkers(pts, 0), [[0, 1, 3], [2], [4]]);
});

test('group near points within 5 m (chains join), not beyond', () => {
    const a = { lat: -33.9, lng: 151.2 };
    const pts = [a, offset(a, 4, 0), offset(a, 8, 0), offset(a, 20, 0), offset(a, 0, -4.9)];
    assert.deepEqual(p.vmGroupMarkers(pts, 5), [[0, 1, 2, 4], [3]]);
});

test('grouping handles invalid points and 5000 points quickly', () => {
    assert.deepEqual(p.vmGroupMarkers([{ lat: NaN, lng: 1 }, { lat: 1, lng: 1 }], 5), [[0], [1]]);
    let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pts = Array.from({ length: 5000 }, () => ({ lat: 47 + rnd() * 8, lng: 6 + rnd() * 9 }));
    pts.push({ ...pts[10] }, { ...pts[10] });
    const t0 = performance.now();
    const groups = p.vmGroupMarkers(pts, 1);
    assert.ok(performance.now() - t0 < 500, 'fast enough');
    const g = groups.find((x) => x.includes(10));
    assert.deepEqual(g, [10, 5000, 5001]);
    assert.equal(groups.reduce((s, x) => s + x.length, 0), pts.length);
});

test('distance', () => {
    const a = { lat: 51.43, lng: 6.77 };
    assert.ok(Math.abs(p.vmDistanceMeters(a, offset(a, 100, 0)) - 100) < 0.5);
    assert.equal(p.vmDistanceMeters(a, a), 0);
});

const minGap = (pos) => {
    let min = Infinity;
    for (let i = 0; i < pos.length; i++) {
        for (let j = i + 1; j < pos.length; j++) min = Math.min(min, Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y));
    }
    return min;
};

test('spiral: circle up to 8, spiral beyond, never overlapping (24 px targets)', () => {
    assert.deepEqual(p.vmSpiralPositions(0), []);
    assert.deepEqual(p.vmSpiralPositions(1), [{ x: 0, y: -40 }]);
    for (const n of [2, 3, 5, 8, 9, 15, 30, 60]) {
        const pos = p.vmSpiralPositions(n);
        assert.equal(pos.length, n);
        assert.ok(minGap(pos) >= 30, n + ': gap ' + minGap(pos));
        assert.ok(pos.every((q) => Math.hypot(q.x, q.y) >= 39.99), n + ': away from the centre');
    }
    // circle: all on one radius, first one on top
    const c = p.vmSpiralPositions(4);
    const r = c.map((q) => Math.hypot(q.x, q.y));
    assert.ok(Math.max(...r) - Math.min(...r) < 0.02);
    assert.ok(c[0].y < 0 && Math.abs(c[0].x) < 0.01);
});

test('cluster threshold', () => {
    assert.equal(p.vmShouldCluster(49, null), false);
    assert.equal(p.vmShouldCluster(50, null), true);
    assert.equal(p.vmShouldCluster(3, ''), true);
    assert.equal(p.vmShouldCluster(3000, 'off'), false);
    assert.equal(p.vmShouldCluster(3000, 'false'), false);
    assert.equal(p.vmShouldCluster(99, '100'), false);
    assert.equal(p.vmShouldCluster(100, '100'), true);
});

test('plain text and escaping', () => {
    assert.equal(p.vmPlainText('<script>x</script><p>a&amp;b</p>  <br>c'), 'a&b c');
    assert.equal(p.vmEscapeHtml('<a href="x">\'</a>'), '&lt;a href=&quot;x&quot;&gt;&#39;&lt;/a&gt;');
});
