// Узнаёт движение туда-сюда: так радио гладят (мышь без кнопки) и трясут (схватив).
const JITTER = 4; // дрожь руки в пару пикселей разворотом не считаем

// length: взмах не короче, пикселей. within: и не дольше, мс. times: сколько таких взмахов подряд нужно
// Возвращает функцию: даёшь ей сдвиг мыши и время, она отвечает true, когда жест готов
export function createStrokes({ length, within, times }) {
  let way = 0;
  let run = 0;
  let back = 0;
  let began = 0;
  let count = 0;
  return (dx, now) => {
    if (!dx) return false;
    if (Math.sign(dx) === way) {
      run += Math.abs(dx);
      back = 0;
      return false;
    }
    back += Math.abs(dx);
    if (way !== 0 && back <= JITTER) return false;
    // Развернулись: прошлый взмах закончен, длинный и быстрый идёт в счёт
    count = run >= length && now - began <= within ? count + 1 : 0;
    way = Math.sign(dx);
    run = back;
    back = 0;
    began = now;
    if (count < times) return false;
    count = 0;
    return true;
  };
}
