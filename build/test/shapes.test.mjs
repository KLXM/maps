import { test } from 'node:test';
import assert from 'node:assert/strict';
import pure from './pure.mjs';

const { vmParseShapeTypes, vmShapeToFeature, vmFeatureToShape, vmExpandCircles, vmCirclePolygon } = pure;

test('allowed shape types', () => {
    assert.deepEqual(vmParseShapeTypes('polygon, circle,foo,polygon'), ['polygon', 'circle']);
    assert.deepEqual(vmParseShapeTypes(['LINE', 'point']), ['line', 'point']);
    assert.deepEqual(vmParseShapeTypes(''), []);
});

test('polygon round trip, closed ring, rounded coordinates', () => {
    const state = { type: 'polygon', vertices: [[6.1, 51.1], [6.2, 51.1], [6.2000004, 51.2]], center: null, radius: 0 };
    const f = vmShapeToFeature(state);
    assert.deepEqual(f.geometry, { type: 'Polygon', coordinates: [[[6.1, 51.1], [6.2, 51.1], [6.2, 51.2], [6.1, 51.1]]] });
    assert.deepEqual(vmFeatureToShape(JSON.stringify(f)).vertices, [[6.1, 51.1], [6.2, 51.1], [6.2, 51.2]]);
    assert.equal(vmShapeToFeature({ type: 'polygon', vertices: [[1, 1], [2, 2]] }), null, 'needs three vertices');
});

test('line, circle and point', () => {
    assert.equal(vmShapeToFeature({ type: 'line', vertices: [[1, 1]] }), null);
    assert.deepEqual(vmShapeToFeature({ type: 'line', vertices: [[1, 1], [2, 2]] }).geometry.type, 'LineString');
    const c = vmShapeToFeature({ type: 'circle', vertices: [], center: [6.77, 51.43], radius: 1499.6 });
    assert.deepEqual(c, { type: 'Feature', properties: { radius: 1500 }, geometry: { type: 'Point', coordinates: [6.77, 51.43] } });
    assert.deepEqual(vmFeatureToShape(c), { type: 'circle', vertices: [], center: [6.77, 51.43], radius: 1500 });
    assert.equal(vmShapeToFeature({ type: 'circle', center: [6.77, 51.43], radius: 0 }), null);
    assert.deepEqual(vmFeatureToShape('51.43,6.77'), { type: 'point', vertices: [], center: [6.77, 51.43], radius: 0 });
    assert.deepEqual(vmFeatureToShape({ type: 'Point', coordinates: [6.77, 51.43] }).type, 'point');
    assert.equal(vmFeatureToShape('{broken'), null);
    assert.equal(vmFeatureToShape({ type: 'Polygon', coordinates: [[[500, 1], [1, 1], [1, 2]]] }), null);
});

test('circles are expanded to polygons for drawing', () => {
    const ring = vmCirclePolygon(6.77, 51.43, 1000, 32);
    assert.equal(ring.length, 33);
    assert.deepEqual(ring[0], ring[32]);
    // north point is ~1000 m away: 1000 / 111195 m per degree
    assert.ok(Math.abs(ring[0][1] - 51.43 - 0.008993) < 0.00001);
    const fc = vmExpandCircles({ type: 'FeatureCollection', features: [
        { type: 'Feature', properties: { radius: 500, name: 'A' }, geometry: { type: 'Point', coordinates: [6.77, 51.43] } },
        { type: 'Feature', properties: { name: 'B' }, geometry: { type: 'Point', coordinates: [6.7, 51.4] } },
    ] });
    assert.equal(fc.features[0].geometry.type, 'Polygon');
    assert.equal(fc.features[0].properties.name, 'A');
    assert.equal(fc.features[1].geometry.type, 'Point');
});
