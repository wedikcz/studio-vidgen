import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTabDirection,
  createTabSlideVariants,
  TAB_INDICATOR_SPRING,
  TAB_SPRING_TRANSITION,
} from './tabMotion';

test('computeTabDirection returns +1 when moving forward in ordered tabs', () => {
  const tabs = ['cast', 'audio', 'optics', 'cache'] as const;
  assert.equal(computeTabDirection(tabs, 'cast', 'optics'), 1);
  assert.equal(computeTabDirection(tabs, 'audio', 'cache'), 1);
});

test('computeTabDirection returns -1 when moving backward in ordered tabs', () => {
  const tabs = ['cast', 'audio', 'optics', 'cache'] as const;
  assert.equal(computeTabDirection(tabs, 'cache', 'cast'), -1);
  assert.equal(computeTabDirection(tabs, 'optics', 'audio'), -1);
});

test('computeTabDirection handles identical or unknown tabs safely', () => {
  const tabs = ['cast', 'audio', 'optics', 'cache'] as const;
  assert.equal(computeTabDirection(tabs, 'optics', 'optics'), 0);
  assert.equal(
    computeTabDirection(tabs as readonly string[], 'unknown', 'audio'),
    1
  );
});

test('createTabSlideVariants produces mirrored directional fade+slide transforms', () => {
  const variants = createTabSlideVariants(20);
  assert.deepEqual(variants.enter(1), { opacity: 0, x: 20 });
  assert.deepEqual(variants.exit(1), { opacity: 0, x: -20 });
  assert.deepEqual(variants.enter(-1), { opacity: 0, x: -20 });
  assert.deepEqual(variants.exit(-1), { opacity: 0, x: 20 });
  assert.deepEqual(variants.center, { opacity: 1, x: 0 });
});

test('createTabSlideVariants sanitizes negative or non-finite distance values', () => {
  const variants = createTabSlideVariants(Number.NaN);
  assert.deepEqual(variants.enter(1), { opacity: 0, x: 18 });
  assert.equal(TAB_SPRING_TRANSITION.duration, 0.22);
  assert.equal(TAB_INDICATOR_SPRING.type, 'spring');
});
