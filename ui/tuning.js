// Поиск станций второй ручкой. Станция спрятана в случайном месте шкалы, после поимки переезжает.
const NEAR = 0.35; // с такого расстояния шум начинает стихать
const CATCH = 0.04; // так близко надо встать
const HOLD = 0.4; // и столько секунд продержаться, чтобы не поймать, просто проскочив
const CLEAR = 6; // секунд чистого эфира после поимки: успеть прочитать, что передают

export function createTuning(random = Math.random) {
  let place = random(); // 0 … 1, на шкале чуть отступаем от краёв
  let at = 0.5;
  let on = false;
  let still = 0;
  let clear = 0;
  const station = () => 0.04 + place * 0.92;
  return {
    start(from) { at = Math.min(1, Math.max(0, from)); on = true; still = 0; },
    turn(delta) { at = Math.min(1, Math.max(0, at + delta)); },
    stop() { on = false; clear = 0; },
    at: () => (on ? at : null), // где стрелка, null: ручку не держат
    near: () => (clear > 0 ? 1 : Math.max(0, 1 - Math.abs(at - station()) / NEAR)), // 1: стоим на станции
    station,
    caught: () => clear > 0,
    close: () => clear > 0 || Math.abs(at - station()) <= CATCH, // уже на станции, осталось не дёргаться
    // Вызывать каждый кадр. true: станция поймана
    step(dt) {
      if (!on) return false;
      if (clear > 0) { clear -= dt; return false; }
      still = Math.abs(at - station()) <= CATCH ? still + dt : 0;
      if (still < HOLD) return false;
      still = 0;
      clear = CLEAR;
      place = (place + 0.3 + random() * 0.4) % 1; // следующая далеко от этой
      return true;
    },
  };
}
