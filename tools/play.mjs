// Живая проверка игр с радио на Windows: node tools/play.mjs <программа> <папка для снимков> [winter]
// С winter проверяет новогоднее (только с 20 декабря по 14 января). Обе половины можно пускать разом
// Гладит, трясёт, бьёт и крутит настоящее окно мышью через отладочный порт. Данные свои, пустые, звук выключен.
// Кнопки плеера и громкость не трогает: музыка на компьютере играет дальше.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [program, dir = 'shots', half] = process.argv.slice(2);
const winter = half === 'winter';
const PORT = winter ? 9380 : 9379;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-radio-play-'));
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ language: 'ru', onlyOne: false, model: 'boombox', noteEverySeconds: [0.5, 1], signalOnceIn: 0, checkUpdates: false, hideInGames: false, hotkeys: { toggle: '', next: '', prev: '', louder: '', quieter: '', show: '' } }));
fs.writeFileSync(path.join(data, 'window.json'), JSON.stringify({ x: winter ? 420 : 40, y: 40, mini: false }));
// До предмета остаётся одно действие: проверяем, что оно правда доходит до ядра
fs.writeFileSync(path.join(data, 'progress.json'), JSON.stringify({ pets: 14, stations: 4, shakes: 4, drums: 99, twangs: 24, notes: 29, xmas: { winter: new Date().getFullYear() - (new Date().getMonth() ? 0 : 1), flakes: 11, shakes: 9 } }));
setTimeout(() => { console.error('ПЛОХО  не успел за 90 секунд'); child.kill(); process.exit(1); }, 90000);
const child = spawn(program, [], { stdio: 'inherit', env: { ...process.env, PIXEL_RADIO_DATA: data, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT} --mute-audio` } });
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
let failed = 0;
const check = (what, ok) => { console.log(ok ? 'ok    ' : 'ПЛОХО ', what); if (!ok) failed++; };

try {
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    page = (await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).catch(() => [])).find((p) => p.type === 'page');
    if (!page) await pause(300);
  }
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  const waiting = new Map();
  let last = 0;
  socket.onmessage = ({ data: text }) => {
    const message = JSON.parse(text);
    if (message.method === 'Runtime.exceptionThrown') check(`ошибка в окне: ${message.params.exceptionDetails.exception?.description}`, false);
    waiting.get(message.id)?.(message.result);
  };
  const call = (method, params = {}) => new Promise((done) => { waiting.set(++last, done); socket.send(JSON.stringify({ id: last, method, params })); });
  await call('Runtime.enable');
  const run = async (expression) => (await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;
  const mouse = (type, x, y, down = false) => call('Input.dispatchMouseEvent', { type, x, y, button: down || type !== 'mouseMoved' ? 'left' : 'none', buttons: down ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
  const shot = async (name) => fs.writeFileSync(path.join(dir, `${winter ? 'winter-' : ''}${name}.png`), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  const part = () => run("document.getElementById('stage').dataset.part");
  const open = async (id) => (await run('radio.init().then((s) => s.progress.unlocked)')).includes(id);
  const click = async (x, y) => { await mouse('mousePressed', x, y, true); await mouse('mouseReleased', x, y); };
  // Радио покачивается, поэтому деталь каждый раз ищем заново. Берём середину найденного
  async function find(name) {
    for (let round = 0; round < 4; round++) {
      const hits = [];
      for (let y = 140; y < 360; y += 9) for (let x = 20; x < 345; x += 9) {
        await mouse('mouseMoved', x, y);
        if (await part() === name) hits.push([x, y]);
        else if (hits.length > 3 && y - hits.at(-1)[1] > 18) return hits[hits.length >> 1];
      }
      if (hits.length) return hits[hits.length >> 1];
    }
    throw new Error(`не нашёл деталь ${name}`);
  }

  await pause(4000);
  // Ноты летят только под музыку. Чужую не включаем: рассказываем окну о выдуманном треке
  // Ядро то и дело присылает настоящий список, поэтому повторяем
  const pretend = () => run("window.__TAURI__.event.emit('sessions', [{ id: 'play-test', playing: true, title: 'Проверка', artist: 'play.mjs', position: 0, duration: 200, updated: Date.now(), volume: 0.5, shuffle: null, repeat: null, dj: false }])");
  if (!winter) {
    // Перед деталью могла пролететь нота или снежинка, поэтому до трёх попыток
    for (let i = 0; i < 3 && !(await open('neon')); i++) {
      await click(...await find('drum'));
      await pause(300);
    }
    check('удар по динамику даёт неон', await open('neon'));

    for (let i = 0; i < 3 && !(await open('flag')); i++) {
      await click(...await find('antenna'));
      await pause(300);
    }
    check('щелчок по антенне даёт флаг', await open('flag'));

    // Пока искали детали, мышь могла погладить радио сама, поэтому смотрим на прирост
    const pets = () => run('radio.init().then((s) => s.progress.values.ears)');
    const before = await pets();
    for (let i = 0; i < 8; i++) for (let x = 0; x <= 60; x += 10) await mouse('mouseMoved', i % 2 ? 210 - x : 150 + x, 300);
    await pause(200);
    await shot('play-pet');
    check('погладили: ушки', await pets() > before && await open('ears'));

  }

  await mouse('mousePressed', 180, 300, true);
  for (let i = 0; i < 8; i++) for (let x = 0; x <= 80; x += 20) await mouse('mouseMoved', i % 2 ? 220 - x : 140 + x, 300, true);
  await mouse('mouseReleased', 180, 300);
  await pause(300);
  await shot('play-shake');
  check('потрясли: звёзды', await open('stars'));
  if (winter) {
    check('праздники идут', await run('radio.init().then((s) => s.progress.festive)'));
    check('потрясли в праздники: снежный шар', await open('globe'));
    const end = Date.now() + 15000;
    while (!(await open('mandarin')) && Date.now() < end) {
      for (let y = 160; y < 350; y += 20) for (let x = 25; x < 340; x += 20) {
        await mouse('mouseMoved', x, y);
        if (await part() === 'flake') { await click(x, y); await pause(100); if (await open('mandarin')) { x = y = 999; } }
      }
    }
    await shot('play-winter');
    check('поймали снежинку: мандарин', await open('mandarin'));
  }
  await pause(5000); // радио само возвращается лицом

  // Ручка ещё качается вместе с радио: берёмся, только если она всё ещё под мышкой
  let [tx, ty] = await find('tuner');
  for (let i = 0; i < 5; i++) {
    await mouse('mouseMoved', tx, ty);
    if (await part() === 'tuner') break;
    [tx, ty] = await find('tuner');
  }
  await mouse('mousePressed', tx, ty, true);
  // Вся шкала это 400 пикселей. Уводим стрелку в самое начало и идём к концу с остановками
  await mouse('mouseMoved', tx - 420, ty, true);
  await pause(200);
  await shot('play-tune');
  check('ручка в руке: видно сигнал', /\[[#.]{10}\]/.test(await run("document.getElementById('text').textContent")));
  await shot('play-signal');
  for (let x = -420; x <= 0 && !(await open('ufo')); x += 20) {
    await mouse('mouseMoved', tx + x, ty, true);
    await pause(600);
  }
  await shot('play-station');
  check('станцию слышно, предмет ждёт очереди', !/предмет/.test(await run("document.getElementById('text').title")));
  check('поймали станцию: тарелка', await open('ufo'));
  if (winter) check('станция праздничная: ёлка', await open('tree'));
  await mouse('mouseReleased', tx, ty);

  if (winter) {
  // Подменяем часы окна: новогодняя ночь и утро после неё
    const clock = (at) => run(`(() => { window.RealDate ??= Date; const shift = new RealDate('${at}') - RealDate.now(); window.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + shift); } }; })()`);
    const [bx, by] = await find('body');
    await clock('2027-01-01T00:20:00');
    // Сообщение о последнем предмете могло ещё не договорить
    for (let i = 0; i < 160 && !(i > 20 && /^С НОВЫМ/.test(await run("document.getElementById('text').title"))); i++) { await pretend(); await pause(100); }
    await shot('play-midnight');
    check('полночь: поздравление', /^С НОВЫМ ГОДОМ/.test(await run("document.getElementById('text').title")));
    for (let i = 0; i < 130; i++) { await pretend(); await pause(100); }
    await shot('play-rockets');
    check('и дальше весь час, с названием трека', /^С НОВЫМ ГОДОМ!\nПроверка/.test(await run("document.getElementById('text').title")));
    await clock('2027-01-01T01:00:00');
    await pretend(); await pause(400);
    check('в час ночи поздравление ушло', !/НОВЫМ/.test(await run("document.getElementById('text').title")));
    await clock('2027-01-01T09:00:00');
    await click(bx, by); await pause(300);
    const words = JSON.parse(fs.readFileSync(new URL('../data/ru.json', import.meta.url), 'utf8'));
    check('утром ворчит', Object.keys(words).filter((k) => k.startsWith('hangover.')).map((k) => words[k]).includes(await run("document.getElementById('text').title")));
    await run('window.Date = RealDate');
  } else {
    // Нота улетает, поэтому кликаем сразу, как попали. Ноты летят вверх от динамиков
    const until = Date.now() + 15000;
    let hit = false;
    while (!hit && Date.now() < until) {
      await pretend();
      for (let y = 150; y < 270 && !hit; y += 30) for (let x = 60; x < 310 && !hit; x += 25) {
        await mouse('mouseMoved', x, y);
        if (await part() === 'note') { await click(x, y); hit = true; }
      }
    }
    await pause(300);
    await shot('play-note');
    check('поймали ноту: уточка', await open('duck'));

    // Разбить (15 ударов) и пожалеть. Шлёпаем по полоске под кассетой: там голый корпус
    await pause(4500);
    const [bx, by] = await find('body');
    for (let i = 0; i < 40 && !(await open('hearts')); i++) {
      await click(bx, by);
      if (i >= 14 && i % 3 === 2) for (let s = 0; s < 8; s++) for (let x = 0; x <= 60; x += 10) await mouse('mouseMoved', s % 2 ? 210 - x : 150 + x, 300);
    }
    await pause(300);
    await shot('play-mercy');
    check('пожалели разбитое: сердечки', await open('hearts'));
  }

  await run("document.getElementById('bagButton').click()");
  await pause(600);
  await shot('play-bag');
  const fits = await run("(() => { const b = document.getElementById('bag').getBoundingClientRect(); return [...document.querySelectorAll('#items .item:not([hidden]), #aboutText')].every((e) => { const r = e.getBoundingClientRect(); return r.right <= b.right + 1 && r.bottom <= b.bottom + 1; }); })()");
  check('инвентарь помещается', fits);
  if (winter) check('новогодний столбик помещается', await run("(() => { const s = document.getElementById('stage').getBoundingClientRect(); const own = [...document.querySelectorAll('#festive .item')]; own.forEach((e) => { e.hidden = false; }); return own.length === 7 && own.every((e) => { const r = e.getBoundingClientRect(); return r.top >= s.top && r.bottom <= s.bottom; }); })()"));
  // Описания всех предметов, открытых и закрытых, на обоих языках
  for (const language of ['ru', 'en']) {
    const texts = JSON.parse(fs.readFileSync(new URL(`../data/${language}.json`, import.meta.url), 'utf8'));
    const all = Object.keys(texts).filter((key) => key.startsWith('item.') && key.endsWith('.name')).flatMap((key) => {
      const id = key.split('.')[1];
      return [`${texts[key]}\n${texts[`item.${id}.text`]}`, texts.itemProgress.replace('{have}', '99.9').replace('{need}', '100').replace('{goal}', texts[`item.${id}.goal`])];
    });
    const tall = await run(`(() => { const about = document.getElementById('aboutText'); const bag = document.getElementById('bag'); document.getElementById('lock').classList.remove('open');
      return ${JSON.stringify(all)}.filter((text) => { about.textContent = text; document.getElementById('lock').classList.toggle('open', text.includes('\\n')); return about.getBoundingClientRect().bottom > bag.getBoundingClientRect().bottom + 1; }); })()`);
    check(`описания помещаются, ${language}: ${JSON.stringify(tall)}`, tall?.length === 0);
  }
} catch (error) {
  check(error.stack, false);
}
spawnSync('taskkill', ['/PID', String(child.pid)]);
await Promise.race([new Promise((done) => child.once('exit', done)), pause(6000)]);
child.kill();
await pause(500);
try { fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* WebView ещё держит файлы, уберёт Windows */ }
process.exit(failed ? 1 : 0);
