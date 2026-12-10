import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCaptureDimensions,
  pickRepresentativeSceneIndices,
  stripDataUrlPrefix,
} from './frameCapture';

test('pickRepresentativeSceneIndices covers hook, finale, and middle beats evenly', () => {
  assert.deepEqual(pickRepresentativeSceneIndices(4, 6), [0, 1, 2, 3]);
  const indices = pickRepresentativeSceneIndices(12, 6);
  assert.equal(indices.length, 6);
  assert.equal(indices[0], 0);
  assert.equal(indices[indices.length - 1], 11);
  // Strictly ascending and unique
  for (let i = 1; i < indices.length; i++) {
    assert.ok(indices[i] > indices[i - 1]);
  }
});

test('pickRepresentativeSceneIndices respects explicit single focus scene index', () => {
  assert.deepEqual(pickRepresentativeSceneIndices(10, 6, 4), [4]);
});

test('getCaptureDimensions matches aspect ratios cleanly', () => {
  assert.deepEqual(getCaptureDimensions('9:16'), { width: 432, height: 768 });
  assert.deepEqual(getCaptureDimensions('16:9'), { width: 640, height: 360 });
  assert.deepEqual(getCaptureDimensions('1:1'), { width: 512, height: 512 });
});

test('stripDataUrlPrefix removes MIME header', () => {
  assert.equal(stripDataUrlPrefix('data:image/jpeg;base64,ABC123'), 'ABC123');
  assert.equal(stripDataUrlPrefix('RAWBASE64'), 'RAWBASE64');
});
