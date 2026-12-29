import test from 'node:test';
import assert from 'node:assert/strict';
import { createStrokes } from '../ui/gestures.js';
import { createTuning } from '../ui/tuning.js';

// Взмахи туда-сюда по 5 пикселей за шаг. Возвращает, сколько раз жест сработал
function wave(stroke, { strokes, length, ms, jitter = false }) {
  let [now, done] = [0, 0];
  for (let i = 0; i < strokes; i++) {
    for (let x = 0; x < length; x += 5) {
      now += ms / (length / 5);
      if (stroke(i % 2 ? -5 : 5, now)) done++;
      if (jitter && x === 10 && stroke(i % 2 ? 2 : -2, now)) done++;
    }
  }
  return done;
}
const shake = () => createStrokes({ length: 40, within: 300, times: 5 });

test('тряска: быстрые длинные взмахи, и дрожь руки счёт не сбивает', () => {
  assert.equal(wave(shake(), { strokes: 6, length: 60, ms: 150 }), 1);
  assert.equal(wave(shake(), { strokes: 6, length: 60, ms: 150, jitter: true }), 1);
  assert.equal(wave(shake(), { strokes: 11, length: 60, ms: 150 }), 2);
});
test('медленные, короткие и редкие движения тряской не считаются', () => {
  assert.equal(wave(shake(), { strokes: 20, length: 60, ms: 600 }), 0);
  assert.equal(wave(shake(), { strokes: 20, length: 20, ms: 100 }), 0);
  assert.equal(wave(shake(), { strokes: 5, length: 60, ms: 150 }), 0);
  assert.equal(wave(shake(), { strokes: 1, length: 900, ms: 200 }), 0);
});
test('станция ловится, если на ней задержаться, и переезжает', () => {
  const tuning = createTuning(() => 0.5);
  assert.equal(tuning.at(), null);
  tuning.start(0);
  assert.equal(tuning.step(1), false);
  assert.equal(tuning.near(), 0);
  const first = tuning.station();
  tuning.turn(first);
  assert.equal(tuning.near(), 1);
  assert.equal(tuning.step(0.3), false, 'проскочить мало');
  assert.equal(tuning.step(0.3), true);
  assert.ok(Math.abs(tuning.station() - first) > 0.25);
  assert.equal(tuning.close(), true);
  assert.equal(tuning.near(), 1, 'после поимки эфир чистый');
  tuning.stop();
  assert.equal(tuning.at(), null);
  assert.equal(tuning.step(9), false);
});
test('станция всегда внутри шкалы', () => {
  const tuning = createTuning();
  for (let i = 0; i < 200; i++) {
    tuning.start(tuning.station());
    assert.equal(tuning.step(0.6), true);
    assert.ok(tuning.station() >= 0.04 && tuning.station() <= 0.96);
    tuning.stop();
  }
});
