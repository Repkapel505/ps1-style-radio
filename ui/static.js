// Помехи при смене трека: сколько ещё шумит эфир и само шипение.
const LENGTH = 1.2; // секунды
const SIGNAL = 9; // сколько держится чужая волна
// Звуки игр: [волна, частота в начале, в конце, через сколько секунд, длина, громкость]
const SOUNDS = {
  drum: [['sine', 160, 45, 0, 0.3, 14]],
  drum2: [['sine', 230, 70, 0, 0.22, 12]],
  antenna: [['sawtooth', 240, 190, 0, 0.45, 3], ['triangle', 485, 380, 0, 0.3, 4]],
  duck: [['sawtooth', 620, 980, 0, 0.1, 4], ['sawtooth', 900, 520, 0.1, 0.16, 4]],
  record: [['sawtooth', 300, 1500, 0, 0.12, 3], ['sawtooth', 1500, 200, 0.14, 0.2, 3]],
  ears: [['triangle', 520, 880, 0, 0.14, 9], ['triangle', 880, 430, 0.14, 0.3, 8]],
  ghost: [['sine', 260, 520, 0, 0.5, 8], ['sine', 520, 240, 0.45, 0.7, 7]],
  ufo: [0, 0.12, 0.24, 0.36].map((at, i) => ['sine', i % 2 ? 1300 : 800, i % 2 ? 800 : 1300, at, 0.14, 6]),
  hammer: [['square', 1250, 1180, 0, 0.18, 3], ['sine', 170, 60, 0, 0.12, 12]],
  windup: [0, 0.07, 0.14, 0.21, 0.28].map((at) => ['square', 1700, 900, at, 0.03, 3]),
  toy: [['triangle', 420, 840, 0, 0.12, 8]],
  pet: [['sawtooth', 27, 24, 0, 0.9, 9]],
  shake: [0, 0.07, 0.13, 0.22, 0.3].map((at, i) => ['square', 2100 + i % 3 * 700, 1900 + i % 3 * 700, at, 0.06, 2]),
  flake: [['sine', 2600, 3100, 0, 0.16, 5]],
  mandarin: [['sine', 300, 620, 0, 0.09, 9], ['sine', 260, 480, 0.12, 0.08, 6]],
  snowman: [['triangle', 700, 350, 0, 0.12, 6], ['triangle', 350, 800, 0.13, 0.18, 6]],
  santa: [0, 0.14, 0.28].map((at) => ['sawtooth', 190, 130, at, 0.12, 5]),
  tree: [1568, 2093, 2637].map((hz, i) => ['sine', hz, hz, i * 0.07, 0.3, 4]),
  groan: [['sawtooth', 75, 48, 0, 0.7, 9]],
  bang: [['sine', 700, 1500, 0, 0.18, 2], ['triangle', 190, 38, 0.18, 0.5, 11], ['square', 2400, 500, 0.2, 0.12, 1.5]],
  // Jingle Bells, 1857: автора давно нет, права ни у кого
  carol: [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659].map((hz, i) => [hz, i]).filter(([hz]) => hz).map(([hz, i]) => ['triangle', hz, hz, i * 0.15, 0.24, 6]),
  station: [523, 659, 784, 1047].map((hz, i) => ['triangle', hz, hz, i * 0.09, 0.22, 7]),
};
const SCALE = [523, 587, 659, 784, 880, 1047]; // пентатоника: любые две ноты подряд звучат складно
const VOWELS = [[700, 1150], [400, 2000], [300, 800], [500, 900], [320, 2300]]; // резонансы гласных: а, э, у, о, и

// getLoudness(): настройку могут поменять на ходу
export function createStatic(getLoudness) {
  let until = 0;
  let loudness = 0;
  let context;
  let strange = false;
  let quietAt = 0;
  let searching = null; // шум и свист, пока крутят ручку настройки

  // Отзвучало всё: отпускаем колонки
  function rest() {
    if (!searching && performance.now() >= Math.max(until, quietAt - 20)) context.suspend();
  }
  function hum(seconds) {
    context ??= new AudioContext();
    context.resume();
    quietAt = Math.max(quietAt, performance.now() + seconds * 1000);
  }

  // Короткий звук из SOUNDS или 'note': пойманная нота случайной высоты
  function play(name) {
    const volume = getLoudness();
    if (volume <= 0) return;
    const hz = SCALE[Math.floor(Math.random() * SCALE.length)];
    const parts = name === 'note' ? [['triangle', hz, hz, 0, 0.35, 8]] : SOUNDS[name] ?? SOUNDS.toy;
    hum(Math.max(...parts.map(([, , , at, length]) => at + length)));
    for (const [type, from, to, at, length, loud] of parts) {
      const start = context.currentTime + at;
      const wave = new OscillatorNode(context, { type, frequency: from });
      const gain = new GainNode(context, { gain: 0 });
      wave.frequency.setValueAtTime(from, start);
      wave.frequency.exponentialRampToValueAtTime(to, start + length);
      gain.gain.setValueAtTime(Math.min(0.35, volume * loud), start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
      wave.connect(gain).connect(context.destination);
      wave.onended = rest;
      wave.start(start);
      wave.stop(start + length);
    }
  }

  // Поиск станции. near от 0 до 1: чем ближе, тем тише шум и ниже свист, как у настоящего приёмника. null: ручку отпустили
  function search(near) {
    const volume = near === null ? 0 : getLoudness();
    if (volume <= 0) {
      if (!searching) return;
      const { source, whistle, out } = searching;
      searching = null;
      out.gain.setTargetAtTime(0, context.currentTime, 0.03);
      hum(0.2);
      source.stop(context.currentTime + 0.2);
      whistle.stop(context.currentTime + 0.2);
      return;
    }
    if (!searching) {
      hum(0);
      const buffer = new AudioBuffer({ length: context.sampleRate, sampleRate: context.sampleRate });
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = new AudioBufferSourceNode(context, { buffer, loop: true });
      const whistle = new OscillatorNode(context, { frequency: 2000 });
      const [air, tone, out] = [0, 0, 1].map((gain) => new GainNode(context, { gain }));
      source.connect(new BiquadFilterNode(context, { type: 'bandpass', Q: 0.7, frequency: 1500 })).connect(air).connect(out);
      whistle.connect(tone).connect(out);
      out.connect(context.destination);
      source.onended = rest;
      source.start();
      whistle.start();
      searching = { source, whistle, air, tone, out };
    }
    const now = context.currentTime;
    searching.air.gain.setTargetAtTime(volume * (1 - near), now, 0.04);
    searching.whistle.frequency.setTargetAtTime(180 + (1 - near) * 1900, now, 0.04);
    searching.tone.gain.setTargetAtTime(volume * near * (1 - near) * 3, now, 0.04);
  }

  function hiss() {
    context ??= new AudioContext();
    context.resume();
    const buffer = new AudioBuffer({ length: context.sampleRate * LENGTH, sampleRate: context.sampleRate });
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const now = context.currentTime;
    const source = new AudioBufferSourceNode(context, { buffer });
    const tuner = new BiquadFilterNode(context, { type: 'bandpass', Q: 0.8 });
    const gain = new GainNode(context, { gain: 0 });
    // Частота скачет, будто кто-то крутит ручку настройки
    for (let t = 0; t < LENGTH; t += 0.12) tuner.frequency.setValueAtTime(700 + Math.random() * 3500, now + t);
    gain.gain.linearRampToValueAtTime(loudness, now + 0.05);
    gain.gain.setValueAtTime(loudness, now + LENGTH * 0.6);
    gain.gain.linearRampToValueAtTime(0, now + LENGTH);
    source.connect(tuner).connect(gain).connect(context.destination);
    source.onended = rest;
    source.start();
  }

  // Удар по корпусу: короткий треск. strength 1: звон разбитого стекла
  function knock(strength) {
    const volume = getLoudness();
    if (volume <= 0) return;
    context ??= new AudioContext();
    context.resume();
    const length = 0.06 + strength * 0.6;
    const buffer = new AudioBuffer({ length: Math.ceil(context.sampleRate * length), sampleRate: context.sampleRate });
    const data = buffer.getChannelData(0);
    // Осколки: редкие щелчки поверх затухающего шума
    for (let i = 0; i < data.length; i++) {
      const left = 1 - i / data.length;
      data[i] = (Math.random() * 2 - 1) * (left ** 6 + (Math.random() < 0.02 ? left : 0) * strength);
    }
    const source = new AudioBufferSourceNode(context, { buffer });
    const tone = new BiquadFilterNode(context, { type: 'bandpass', Q: 0.6, frequency: 900 + strength * 3200 });
    source.connect(tone).connect(new GainNode(context, { gain: Math.min(0.4, volume * (4 + strength * 4)) })).connect(context.destination);
    // Удары частят: засыпаем, только когда всё отзвучало
    quietAt = Math.max(quietAt, performance.now() + length * 1000);
    source.onended = rest;
    source.start();
  }

  // Голос из помех: гудение через резонансы гласных. Слов нет, но кажется, что кто-то говорит
  function voice() {
    context ??= new AudioContext();
    context.resume();
    const now = context.currentTime;
    const throat = new OscillatorNode(context, { type: 'sawtooth', frequency: 82 });
    const speech = new GainNode(context, { gain: 0 });
    const formants = [0, 1].map(() => new BiquadFilterNode(context, { type: 'bandpass', Q: 9 }));
    for (const filter of formants) throat.connect(filter).connect(speech);
    for (let t = 1.2; t < SIGNAL - 1; t += 0.13 + Math.random() * 0.12) {
      const vowel = VOWELS[Math.floor(Math.random() * VOWELS.length)];
      formants.forEach((filter, i) => filter.frequency.setTargetAtTime(vowel[i], now + t, 0.03));
      throat.frequency.setTargetAtTime(70 + Math.random() * 28, now + t, 0.05);
      speech.gain.setTargetAtTime(Math.random() < 0.22 ? 0 : loudness * 5, now + t, 0.025);
    }
    speech.gain.setTargetAtTime(0, now + SIGNAL - 1, 0.1);
    speech.connect(context.destination);
    throat.start();
    throat.stop(now + SIGNAL);
    throat.onended = rest;
  }

  return {
    knock,
    play,
    search,
    // Чужая волна. Возвращает, сколько миллисекунд она продлится
    signal() {
      loudness = getLoudness();
      strange = true;
      until = performance.now() + SIGNAL * 1000;
      if (loudness > 0) { hiss(); voice(); }
      return SIGNAL * 1000;
    },
    strange: () => strange && performance.now() < until,
    // Пока true, вместо букв каша
    garbled: () => until - performance.now() > (strange ? (SIGNAL - LENGTH) * 1000 : 0),
    start() {
      loudness = getLoudness();
      strange = false;
      until = performance.now() + LENGTH * 1000;
      if (loudness > 0) hiss();
    },
    // 1 в начале помех, 0 когда волна поймана
    amount() {
      const left = until - performance.now();
      if (left <= 0) return 0;
      return strange ? 0.3 : Math.min(1, left / (LENGTH * 600));
    },
  };
}
