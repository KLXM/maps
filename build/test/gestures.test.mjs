// node --test build/test – scroll protection (cooperative gestures) of the component
import { test } from 'node:test';
import assert from 'node:assert/strict';
import p from './pure.mjs';

test('scroll protection: on by default, attribute wins over the site default', () => {
    assert.equal(p.vmScrollProtectionFor(null, undefined), true);
    assert.equal(p.vmScrollProtectionFor(null, 'off'), false);
    assert.equal(p.vmScrollProtectionFor('', 'off'), true, 'bare attribute switches it on');
    assert.equal(p.vmScrollProtectionFor('on', 'off'), true);
    for (const off of ['off', 'false', '0', 'no', ' OFF ']) assert.equal(p.vmScrollProtectionFor(off, undefined), false, off);
});
