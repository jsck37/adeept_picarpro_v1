// v1.6.17: окно captive portal («Регистрация в сети») и быстрые кнопки
// полноэкранного режима. Интеграционная проверка в jsdom (нужен пакет jsdom;
// без него тесты пропускаются). Проверяется поведение, а не вёрстка: jsdom
// не считает layout и не применяет @media, поэтому «раскладка повёрнута»
// задаётся inline-transform у оверлея (app.js различает поворот по
// computed transform), а прокрутка окна — заглушкой window.scrollTo.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { JSDOM = null; }
const STATIC = path.join(__dirname, '../../picarpro/web/static');
const HTML = fs.readFileSync(path.join(STATIC, 'index.html'), 'utf8')
  .replace(/<script src="[^"]+"><\/script>/g, '');
const read = (f) => fs.readFileSync(path.join(STATIC, f), 'utf8');

const UA_WEBVIEW = 'Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36';
const UA_ANDROID_BROWSER = 'Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Mobile Safari/537.36';
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const UA_IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const UA_DESKTOP = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const PI = 'http://10.42.0.1:5000/';

// opts: url, ua, coarse, mark (добавить ?portal=1), autoDrive (localStorage),
//       sessionOff (sessionStorage picarpro_portal_drive=0), fullscreenEnabled
function boot(t, opts) {
  opts = opts || {};
  const url = (opts.url || PI) + (opts.mark ? '?portal=1' : '');
  const dom = new JSDOM(HTML, { url, userAgent: opts.ua || UA_DESKTOP,
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  t.after(() => w.close());       // в app.js есть таймеры — незакрытые окна держат процесс
  // опция userAgent у этой версии jsdom не действует — UA задаём вручную
  Object.defineProperty(w.navigator, 'userAgent', { value: opts.ua || UA_DESKTOP, configurable: true });
  if (opts.autoDrive !== undefined) w.localStorage.setItem('autoDrive', opts.autoDrive);
  if (opts.sessionOff) w.sessionStorage.setItem('picarpro_portal_drive', '0');
  w.matchMedia = (q) => ({ matches: !!opts.coarse && /pointer:\s*coarse/.test(q), media: q,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  const scrolls = [];
  let pageY = 0;
  w.scrollTo = (x, y) => { scrolls.push([x, y]); pageY = y; };
  try { Object.defineProperty(w, 'pageYOffset', { get: () => pageY, configurable: true }); } catch (e) {}
  const scrolled = (y) => { pageY = y; w.dispatchEvent(new w.Event('scroll')); };
  if (opts.fullscreenEnabled !== undefined) {
    Object.defineProperty(w.document, 'fullscreenEnabled', { value: opts.fullscreenEnabled, configurable: true });
  }
  const sockets = [];
  class FakeWS {
    constructor(url) { this.url = url; this.sent = []; this.readyState = 0; sockets.push(this); }
    send(m) { this.sent.push(JSON.parse(m)); }
    close() { this.readyState = 3; if (this.onclose) this.onclose(); }
    open() { this.readyState = 1; if (this.onopen) this.onopen(); }
    msg(obj) { this.onmessage({ data: JSON.stringify(obj) }); }
  }
  FakeWS.OPEN = 1; FakeWS.CONNECTING = 0;
  w.WebSocket = FakeWS;
  w.fetch = () => Promise.resolve({ status: 200, json: () => Promise.resolve({ lines: [] }) });
  w.prompt = () => '';
  w.confirm = () => true;
  w.Element.prototype.setPointerCapture = function () {};
  w.Element.prototype.releasePointerCapture = function () {};
  const rect = { left: 0, top: 0, width: 140, height: 140, right: 140, bottom: 140 };
  w.Element.prototype.getBoundingClientRect = function () { return rect; };
  // как в index.html: boot.js в <head>, словари и логика — в конце <body>
  w.eval(read('boot.js'));
  w.eval(read('translate/ru.js'));
  w.eval(read('translate/en.js'));
  w.eval(read('panel-core.js'));
  w.eval(read('app.js'));
  const ws = sockets[0];
  ws.open();
  return { w, ws, doc: w.document, sockets, scrolls, scrolled, html: w.document.documentElement };
}

function pointer(w, el, type, id, x, y) {
  const e = new w.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(e, {
    pointerId: { value: id }, clientX: { value: x }, clientY: { value: y },
  });
  el.dispatchEvent(e);
}
const moves = (ws) => ws.sent.filter((m) => m.cmd === 'move').map((m) => m.params.dir);
const lastCmd = (ws, cmd) => ws.sent.filter((m) => m.cmd === cmd).pop();
const lastToast = (doc) => doc.querySelector('.toast-container').lastChild.textContent;
const has = (el, cls) => el.classList.contains(cls);

// ---------------------------------------------------------------- portal: вход

test('окно портала Android: режим включается даже после ручного выхода, autoDrive не трогается, плашка с intent-ссылкой',
  { skip: !JSDOM }, (t) => {
    const { w, ws, doc, html, scrolls } = boot(t, { mark: true, ua: UA_WEBVIEW, coarse: true, autoDrive: '0' });
    assert.ok(has(doc.body, 'drive-mode'), 'режим управления не включён');
    assert.ok(!has(html, 'drive-boot'), 'ранний класс boot.js не снят после входа в режим');
    assert.strictEqual(doc.getElementById('drive-stage').querySelector('.camera-wrap') !== null, true,
      'видео не перенесено в оверлей');
    // отказ от авто-режима (autoDrive=0) переживает подключение к Wi-Fi робота
    assert.strictEqual(doc.defaultView.localStorage.getItem('autoDrive'), '0',
      'режим, навязанный окном портала, перезаписал отказ пользователя');
    assert.ok(has(html, 'portal-ui'), 'нет класса запаса места под плашку');
    assert.strictEqual(w.location.search, '?portal=1');
    const banner = doc.getElementById('portal-banner');
    assert.ok(has(banner, 'visible'), 'плашка не показана');
    assert.ok(!has(banner, 'ios') && !has(banner, 'stuck'), 'без нажатия — путь вручную не показываем');
    assert.match(doc.getElementById('portal-hint').textContent, /Открыть в браузере|откроется на весь экран/i);
    assert.match(doc.getElementById('portal-manual').textContent, /Использовать эту сеть/);
    // кнопка — ссылка <a>: только у неё системное окно Android перехватывает навигацию
    const link = doc.getElementById('portal-open');
    assert.strictEqual(link.tagName, 'A', '«Открыть в браузере» должна быть ссылкой <a>');
    assert.strictEqual(link.href,
      'intent://10.42.0.1:5000/#Intent;scheme=http;S.browser_fallback_url=' +
      encodeURIComponent(PI + '?portal=1') + ';end');
    assert.match(link.textContent, /Открыть в браузере/);
    assert.strictEqual(doc.getElementById('portal-addr').value, PI);
    // «запас прокрутки»: страница прокручена от верха
    assert.deepStrictEqual(scrolls.at(-1), [0, 600]);
    assert.ok(ws.sent.some((m) => m.cmd === 'hello'), 'WebSocket не подключён');
  });

test('окно портала: выход из режима запоминается на сессию — повторная загрузка страницы режим не навязывает',
  { skip: !JSDOM }, (t) => {
    const first = boot(t, { mark: true, ua: UA_WEBVIEW, coarse: true, autoDrive: '0' });
    first.doc.getElementById('drive-exit').click();
    assert.ok(!has(first.doc.body, 'drive-mode'));
    assert.strictEqual(first.w.sessionStorage.getItem('picarpro_portal_drive'), '0', 'выход не запомнен');
    assert.ok(!has(first.doc.getElementById('portal-banner'), 'visible'), 'плашка осталась после выхода');
    assert.ok(!has(first.html, 'portal-ui'));
    assert.strictEqual(first.html.style.getPropertyValue('--portal-reserve'), '0px');
    assert.deepStrictEqual(first.scrolls.at(-1), [0, 0], 'страница не возвращена к началу');
    // «обновили страницу» в том же окне: boot.js не показывает оверлей заранее,
    // app.js в режим не входит
    const again = boot(t, { mark: true, ua: UA_WEBVIEW, coarse: true, autoDrive: '0', sessionOff: true });
    assert.ok(!has(again.doc.body, 'drive-mode'), 'режим навязан после ручного выхода');
    assert.ok(!has(again.html, 'drive-boot') && !has(again.html, 'portal-ui'));
    assert.ok(!has(again.doc.getElementById('portal-banner'), 'visible'));
    assert.strictEqual(again.w.localStorage.getItem('autoDrive'), '0');
    assert.deepStrictEqual(again.scrolls, [], 'запас прокрутки включён без режима');
    // в этом окне из режима уже выходили — остаётся обычное правило авто-входа:
    // не отказывался раньше — режим включается и запоминается
    const want = boot(t, { mark: true, ua: UA_WEBVIEW, coarse: true, sessionOff: true });
    assert.ok(has(want.doc.body, 'drive-mode'), 'авто-вход не сработал');
    assert.strictEqual(want.w.localStorage.getItem('autoDrive'), '1');
    assert.ok(has(want.doc.getElementById('portal-banner'), 'visible'));
  });

test('окно портала: настольный браузер с меткой — без режима, метка убрана из адреса, плашки нет',
  { skip: !JSDOM }, (t) => {
    const { doc, html, w, scrolls } = boot(t, { mark: true });
    assert.ok(!has(doc.body, 'drive-mode') && !has(html, 'drive-boot'));
    assert.strictEqual(w.location.search, '', 'метка ?portal=1 осталась в адресе');
    assert.ok(!has(doc.getElementById('portal-banner'), 'visible') && !has(html, 'portal-ui'));
    assert.deepStrictEqual(scrolls, [], 'запас прокрутки включён без режима');
  });

test('окно портала: настоящий браузер на телефоне — режим включается сразу, метка убирается, плашки нет',
  { skip: !JSDOM }, (t) => {
    const { doc, html, w } = boot(t, { mark: true, ua: UA_ANDROID_BROWSER, coarse: true, autoDrive: '0' });
    assert.ok(has(doc.body, 'drive-mode'), 'после перехода из окна портала режим не включился');
    assert.strictEqual(w.location.search, '');
    assert.ok(!has(doc.getElementById('portal-banner'), 'visible') && !has(html, 'portal-ui'),
      'плашка «это окно входа в сеть» показана в браузере');
    assert.strictEqual(w.localStorage.getItem('autoDrive'), '0', 'отказ пользователя перезаписан');
  });

test('iPad: Safari с Fullscreen API — браузер; без него — мини-браузер Apple с путём вручную',
  { skip: !JSDOM }, (t) => {
    const safari = boot(t, { mark: true, ua: UA_IPAD, coarse: true, fullscreenEnabled: true });
    assert.strictEqual(safari.w.location.search, '', 'Safari на iPad принят за окно портала');
    assert.ok(!has(safari.doc.getElementById('portal-banner'), 'visible'));
    const cna = boot(t, { mark: true, ua: UA_IPAD, coarse: true, fullscreenEnabled: false });
    const banner = cna.doc.getElementById('portal-banner');
    assert.ok(has(cna.doc.body, 'drive-mode'));
    assert.ok(has(banner, 'visible') && has(banner, 'ios'));
    assert.match(cna.doc.getElementById('portal-manual').textContent, /Safari/);
    assert.strictEqual(cna.doc.getElementById('portal-addr').value, PI);
  });

test('iPhone: плашка мини-браузера Apple (класс ios, переход в Safari вручную)', { skip: !JSDOM }, (t) => {
  const { doc, html } = boot(t, { mark: true, ua: UA_IPHONE, coarse: true, autoDrive: '0' });
  assert.ok(has(doc.body, 'drive-mode'));
  const banner = doc.getElementById('portal-banner');
  assert.ok(has(banner, 'visible') && has(banner, 'ios') && has(html, 'portal-ui'));
  assert.match(doc.getElementById('portal-manual').textContent, /Safari/);
  assert.ok(!has(banner, 'stuck'));
});

// ---------------------------------------------------------------- повёрнутая раскладка

test('повёрнутая раскладка: жест вправо по экрану = вперёд, вниз = вправо, влево = назад',
  { skip: !JSDOM }, (t) => {
    const { w, ws, doc } = boot(t, { mark: true, ua: UA_ANDROID_BROWSER, coarse: true });
    const overlay = doc.getElementById('drive-overlay');
    const fsWheels = doc.getElementById('fs-joystick-container');
    const wheels = doc.getElementById('joystick-container');
    overlay.style.transform = 'translateX(100vw) rotate(90deg)';   // как CSS в портретном окне
    // телефон держат верхом влево: экранное «вправо» — это «вверх» для робота
    pointer(w, fsWheels, 'pointerdown', 1, 70, 70);
    pointer(w, fsWheels, 'pointermove', 1, 110, 70);
    assert.strictEqual(moves(ws).pop(), 'forward', 'жест вправо по экрану');
    pointer(w, fsWheels, 'pointermove', 1, 70, 110);
    assert.strictEqual(moves(ws).pop(), 'steer_right', 'жест вниз по экрану');
    pointer(w, fsWheels, 'pointermove', 1, 30, 70);
    assert.strictEqual(moves(ws).pop(), 'backward', 'жест влево по экрану');
    pointer(w, fsWheels, 'pointerup', 1, 30, 70);
    // джойстики обычной панели не повёрнуты — даже когда оверлей с transform
    pointer(w, wheels, 'pointerdown', 2, 70, 70);
    pointer(w, wheels, 'pointermove', 2, 110, 70);
    assert.strictEqual(moves(ws).pop(), 'steer_right', 'джойстик панели пересчитан зря');
    pointer(w, wheels, 'pointerup', 2, 110, 70);
    // настоящий landscape: у оверлея нет transform — жесты обычные
    overlay.style.transform = 'none';
    pointer(w, fsWheels, 'pointerdown', 3, 70, 70);
    pointer(w, fsWheels, 'pointermove', 3, 110, 70);
    assert.strictEqual(moves(ws).pop(), 'steer_right', 'без поворота жест вправо по экрану');
    pointer(w, fsWheels, 'pointermove', 3, 70, 110);
    assert.strictEqual(moves(ws).pop(), 'backward', 'без поворота жест вниз по экрану');
    pointer(w, fsWheels, 'pointerup', 3, 70, 110);
  });

test('запас прокрутки: страница держится прокрученной, пока включён режим', { skip: !JSDOM }, (t) => {
  const { ws, doc, scrolls, scrolled } = boot(t, { mark: true, ua: UA_WEBVIEW, coarse: true });
  assert.ok(doc.getElementById('scroll-guard'), 'нет поля запаса прокрутки');
  assert.deepStrictEqual(scrolls.at(-1), [0, 600], 'при входе в режим страница не прокручена');
  scrolls.length = 0;
  scrolled(0);                        // окно вернуло страницу к верху
  assert.deepStrictEqual(scrolls, [[0, 600]], 'запас не восстановлен');
  scrolls.length = 0;
  scrolled(700);                     // прокручено дальше — не трогаем
  assert.deepStrictEqual(scrolls, [], 'лишний вызов прокрутки');
  scrolls.length = 0;
  scrolled(599);
  assert.deepStrictEqual(scrolls, [[0, 600]]);
  scrolls.length = 0;
  doc.getElementById('drive-exit').click();
  assert.deepStrictEqual(scrolls, [[0, 0]], 'после выхода страница не возвращена к началу');
  scrolls.length = 0;
  scrolled(0);
  assert.deepStrictEqual(scrolls, [], 'запас включён после выхода');
  // настольному браузеру (мышь) запас не нужен: жеста «обновить» там нет
  const desk = boot(t, {});
  desk.doc.getElementById('fs-enter-btn').click();
  assert.ok(has(desk.doc.body, 'drive-mode'));
  assert.deepStrictEqual(desk.scrolls, [], 'на десктопе страница прокручена');
});

test('плашка: после нажатия без перехода показывается путь вручную; ✕ скрывает до следующей загрузки; тексты — на языке интерфейса',
  { skip: !JSDOM }, async (t) => {
    const { w, doc, html } = boot(t, { mark: true, ua: UA_WEBVIEW, coarse: true });
    const banner = doc.getElementById('portal-banner');
    doc.getElementById('drive-overlay').style.transform = 'translateX(100vw) rotate(90deg)';
    w.dispatchEvent(new w.Event('resize'));
    // в повёрнутой раскладке над управлением оставлено место по высоте плашки
    assert.strictEqual(html.style.getPropertyValue('--portal-reserve'), '144px');
    doc.getElementById('portal-open').click();
    assert.strictEqual(w.sessionStorage.getItem('picarpro_portal_tried'), '1', 'попытка не запомнена');
    assert.ok(!has(banner, 'stuck'), 'путь вручную показан раньше времени');
    await new Promise((r) => setTimeout(r, 1700));
    assert.ok(has(banner, 'stuck'), 'страница никуда не ушла — путь вручную не показан');
    // уже пробовали — после загрузки страницы подсказка сразу с путём вручную
    const re = boot(t, { mark: true, ua: UA_WEBVIEW, coarse: true });
    re.w.sessionStorage.setItem('picarpro_portal_tried', '1');
    re.w.eval('syncPortalBanner()');
    assert.ok(has(re.doc.getElementById('portal-banner'), 'stuck'));
    // язык интерфейса меняет тексты плашки
    w.eval('setLang("en")');
    assert.match(doc.getElementById('portal-hint').textContent, /opens full screen in landscape/);
    assert.match(doc.getElementById('portal-manual').textContent, /Use this network as is/);
    assert.strictEqual(doc.getElementById('portal-copy').textContent, 'Copy');
    assert.strictEqual(doc.getElementById('portal-close').title, 'Hide the hint');
    w.eval('setLang("ru")');
    assert.match(doc.getElementById('portal-hint').textContent, /Игнорировать и открыть браузер/);
    assert.strictEqual(doc.getElementById('portal-close').title, 'Скрыть подсказку');
    doc.getElementById('portal-close').click();
    assert.ok(!has(banner, 'visible'), 'плашка не скрыта');
    assert.ok(!has(html, 'portal-ui'), 'запас места остался под скрытой плашкой');
    assert.strictEqual(html.style.getPropertyValue('--portal-reserve'), '0px');
  });

test('плашка: «Копировать» — буфер обмена, запасной путь и честный отказ', { skip: !JSDOM }, async (t) => {
  const { w, doc } = boot(t, { mark: true, ua: UA_WEBVIEW, coarse: true });
  const copied = [];
  w.document.execCommand = () => true;
  doc.getElementById('portal-copy').click();
  assert.strictEqual(lastToast(doc), 'Адрес скопирован: ' + PI);
  // поле адреса выделено целиком — если copy не сработал, копируем из меню
  assert.strictEqual(doc.getElementById('portal-addr').selectionStart, 0);
  assert.strictEqual(doc.getElementById('portal-addr').selectionEnd, PI.length);
  w.navigator.clipboard = { writeText: (s) => { copied.push(s); return Promise.resolve(); } };
  doc.getElementById('portal-copy').click();
  await new Promise((r) => setImmediate(r));
  assert.deepStrictEqual(copied, [PI], 'адрес не записан в буфер обмена');
  assert.strictEqual(lastToast(doc), 'Адрес скопирован: ' + PI);
  // буфер недоступен и copy не сработал — говорим как есть, адрес остаётся выделенным
  w.navigator.clipboard = undefined;
  w.document.execCommand = () => false;
  doc.getElementById('portal-copy').click();
  assert.match(lastToast(doc), /Не удалось скопировать автоматически/);
  assert.strictEqual(doc.getElementById('portal-addr').selectionEnd, PI.length);
});

// ---------------------------------------------------------------- быстрые кнопки

test('«Радуга»: нижняя подсветка включается и выключается, карточка и статус синхронизированы',
  { skip: !JSDOM }, (t) => {
    const { ws, doc } = boot(t);
    const btn = doc.getElementById('fs-led-rainbow');
    const card = (mode) => doc.querySelector('#led-group .gbtn[data-led="' + mode + '"]');
    assert.ok(has(btn, 'off') && has(card('off'), 'active'), 'неверное исходное состояние');
    btn.click();
    // цвет — текущий в карточке подсветки (по умолчанию #ff0000)
    assert.deepStrictEqual(lastCmd(ws, 'led').params, { mode: 'rainbow', color: [255, 0, 0] });
    assert.ok(has(btn, 'on') && has(card('rainbow'), 'active') && !has(card('off'), 'active'));
    btn.click();
    assert.strictEqual(lastCmd(ws, 'led').params.mode, 'off');
    assert.ok(has(btn, 'off') && has(card('off'), 'active') && !has(card('rainbow'), 'active'));
    // сервер — единственный источник состояния: подтверждение приходит в статусе
    ws.msg({ type: 'status', delta: true, data: { led_mode: 'breath' } });
    assert.ok(has(btn, 'off') && has(card('breath'), 'active') && !has(card('off'), 'active'));
    ws.msg({ type: 'status', delta: true, data: { led_mode: 'rainbow' } });
    assert.ok(has(btn, 'on') && has(card('rainbow'), 'active'), 'кнопка не зажглась по статусу');
    // карточка после рефакторинга работает как раньше
    card('police').click();
    assert.strictEqual(lastCmd(ws, 'led').params.mode, 'police');
    assert.ok(has(card('police'), 'active') && has(btn, 'off'));
  });

test('«YOLO»: включает и выключает YOLO Маску, статус с сервера гасит кнопку при другом режиме',
  { skip: !JSDOM }, (t) => {
    const { ws, doc } = boot(t);
    const btn = doc.getElementById('fs-yolo');
    const card = (mode) => doc.querySelector('.cv-btn[data-cv="' + mode + '"]');
    const badge = doc.getElementById('cv-badge');
    assert.ok(has(btn, 'off') && has(card('none'), 'active'));
    btn.click();
    const cmds = ws.sent.map((m) => m.cmd);
    assert.deepStrictEqual(cmds.slice(-2), ['auto', 'cv_mode'], 'порядок команд');
    assert.deepStrictEqual(ws.sent.at(-2).params, { func: 'stop' }, 'робот должен стоять');
    assert.deepStrictEqual(ws.sent.at(-1).params, { mode: 'yoloSeg' });
    assert.ok(has(btn, 'on') && has(card('yoloSeg'), 'active') && !has(card('none'), 'active'));
    assert.ok(has(badge, 'visible'), 'бейдж режима не показан');
    assert.match(badge.textContent, /YOLO/);
    btn.click();
    assert.deepStrictEqual(ws.sent.at(-2).params, { func: 'stop' });
    assert.deepStrictEqual(ws.sent.at(-1).params, { mode: 'none' });
    assert.ok(has(btn, 'off') && has(card('none'), 'active') && !has(badge, 'visible'));
    ws.msg({ type: 'status', delta: true, data: { cv_mode: 'yoloSeg' } });
    assert.ok(has(btn, 'on') && has(card('yoloSeg'), 'active'), 'кнопка не зажглась по статусу');
    ws.msg({ type: 'status', delta: true, data: { cv_mode: 'trackHand' } });
    assert.ok(has(btn, 'off') && has(card('trackHand'), 'active'), 'кнопка не погасла при другом режиме');
    assert.match(badge.textContent, /Рука/);
    // карточка после рефакторинга работает как раньше
    card('findColor').click();
    assert.deepStrictEqual(lastCmd(ws, 'auto').params, { func: 'findColor' });
    assert.strictEqual(doc.getElementById('hand-color-row').style.display, '', 'HSV не показан для «Цвет»');
    card('none').click();
    assert.deepStrictEqual(lastCmd(ws, 'cv_mode').params, { mode: 'none' });
    assert.strictEqual(doc.getElementById('hand-color-row').style.display, 'none');
    card('yoloSeg').click();
    assert.deepStrictEqual(lastCmd(ws, 'cv_mode').params, { mode: 'yoloSeg' });
    assert.ok(has(btn, 'on'), 'карточка и быстрая кнопка разошлись');
  });

// ---------------------------------------------------------------- boot.js

function bootOnly(t, opts) {
  opts = opts || {};
  const dom = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>',
    { url: PI + (opts.mark ? '?portal=1' : ''), userAgent: opts.ua || UA_WEBVIEW,
      runScripts: 'outside-only' });
  const w = dom.window;
  t.after(() => w.close());
  Object.defineProperty(w.navigator, 'userAgent', { value: opts.ua || UA_WEBVIEW, configurable: true });
  if (opts.autoDrive !== undefined) w.localStorage.setItem('autoDrive', opts.autoDrive);
  if (opts.sessionOff) w.sessionStorage.setItem('picarpro_portal_drive', '0');
  w.matchMedia = (q) => ({ matches: !!opts.coarse && /pointer:\s*coarse/.test(q) });
  w.eval(read('boot.js'));
  return { w, html: w.document.documentElement };
}

test('boot.js: ранний класс режима — тот же критерий, что у авто-входа app.js', { skip: !JSDOM }, (t) => {
  const names = (h) => [...h.classList];
  // тач-устройство, пользователь не отказывался — оверлей виден до app.js
  assert.deepStrictEqual(names(bootOnly(t, { coarse: true }).html), ['drive-boot']);
  assert.deepStrictEqual(names(bootOnly(t, { coarse: true, autoDrive: '1' }).html), ['drive-boot']);
  // сам вышел раньше — не навязываем
  assert.deepStrictEqual(names(bootOnly(t, { coarse: true, autoDrive: '0' }).html), []);
  // окно портала открывает режим даже после ручного выхода + место под плашку
  assert.deepStrictEqual(names(bootOnly(t, { coarse: true, autoDrive: '0', mark: true }).html).sort(),
    ['drive-boot', 'portal-ui']);
  // но в этой сессии окна из режима вышли — не возвращаем
  assert.deepStrictEqual(names(bootOnly(t, { coarse: true, autoDrive: '0', mark: true, sessionOff: true }).html), []);
  // окно портала + отказ от авто-режима не мешают друг другу: browser UA — без плашки
  assert.deepStrictEqual(names(bootOnly(t, { coarse: true, mark: true, ua: UA_ANDROID_BROWSER }).html), ['drive-boot']);
  assert.deepStrictEqual(names(bootOnly(t, { coarse: true, mark: true, ua: UA_IPHONE }).html).sort(),
    ['drive-boot', 'portal-ui']);
  // мышь/трекпад — режим при открытии не нужен
  assert.deepStrictEqual(names(bootOnly(t, { mark: true }).html), []);
  assert.deepStrictEqual(names(bootOnly(t, { autoDrive: '0' }).html), []);
});

test('boot.js: app.js не ответил за 3 с — ранний класс снимается, чтобы не остаться с пустым экраном',
  { skip: !JSDOM }, async (t) => {
    const { w, html } = bootOnly(t, { coarse: true });
    assert.ok(has(html, 'drive-boot'));
    w.document.body.classList.add('drive-mode');   // app.js успел войти в режим
    await new Promise((r) => setTimeout(r, 3300));
    assert.ok(has(html, 'drive-boot'), 'класс снят при включённом режиме');
    const idle = bootOnly(t, { coarse: true });
    await new Promise((r) => setTimeout(r, 3300));
    assert.ok(!has(idle.html, 'drive-boot'), 'класс не снят без ответа app.js');
  });

// ---------------------------------------------------------------- разметка

test('index.html: boot.js в <head> раньше app.js; кнопки и плашка на своих местах', () => {
  const html = read('index.html');
  const head = html.slice(0, html.indexOf('</head>'));
  assert.match(head, /<script src="boot\.js"><\/script>/, 'boot.js не подключён в <head>');
  assert.match(head, /<script src="theme\.js"><\/script>\s*(<!--[^\n]*-->\s*)?<script src="boot\.js"><\/script>/,
    'boot.js должен идти сразу после theme.js');
  assert.ok(head.indexOf('boot.js') < head.indexOf('style.css'), 'boot.js должен идти до style.css');
  assert.ok(html.indexOf('boot.js') < html.indexOf('app.js'));
  assert.match(html, /<meta name="viewport" content="[^"]*viewport-fit=cover[^"]*">/, 'нет viewport-fit=cover');
  const quick = html.slice(html.indexOf('id="drive-quickbar"'), html.indexOf('id="portal-banner"'));
  assert.ok(quick.length > 200, 'не найден статус-бар полноэкранного режима');
  assert.match(quick, /id="fs-led-rainbow"[\s\S]*data-i18n-title="q_rainbow_title"/);
  assert.match(quick, /id="fs-yolo"[\s\S]*data-i18n-title="q_yolo_title"/);
  assert.match(html, /<a class="portal-open" id="portal-open" href="#" role="button">/);
  for (const id of ['portal-banner', 'portal-hint', 'portal-open', 'portal-manual',
    'portal-addr', 'portal-copy', 'portal-close', 'scroll-guard']) {
    assert.ok(html.includes('id="' + id + '"'), 'нет #' + id);
  }
  // словари RU/EN содержат все ключи плашки и новых кнопок (наборы совпадают)
  const keys = (dict) => [...read('translate/' + dict + '.js').matchAll(/^\s{4}([a-z0-9_]+):/gm)].map((m) => m[1]);
  const ru = new Set(keys('ru')), en = new Set(keys('en'));
  for (const k of ['q_rainbow_title', 'q_yolo', 'q_yolo_title', 'portal_title', 'portal_open_browser',
    'portal_android_hint', 'portal_android_manual', 'portal_ios_manual', 'portal_copy',
    'portal_copied_fmt', 'portal_copy_select', 'portal_close']) {
    assert.ok(ru.has(k) && en.has(k), 'ключа ' + k + ' нет в словаре');
  }
  // наборы совпадают (у русского есть лишняя форма склонения «_few»)
  assert.deepStrictEqual([...ru].filter((k) => !/_few$/.test(k)).sort(), [...en].sort(),
    'наборы ключей RU и EN разошлись');
  // каждые data-i18n* ключи разметки переведены
  for (const m of html.matchAll(/data-i18n(?:-title|-aria)?="([^"]+)"/g)) {
    assert.ok(ru.has(m[1]) && en.has(m[1]), 'data-i18n ключ не переведён: ' + m[1]);
  }
});

test('css: повёрнутая раскладка, запас прокрутки и плашка — на тех же селекторах, что в JS', () => {
  const css = read('style.css');
  assert.match(css, /html\.drive-boot #drive-overlay,body\.drive-mode #drive-overlay\{[^}]*rotate\(90deg\)/s,
    'нет поворота раскладки для тач-устройства в портрете');
  assert.match(css, /@media \(orientation: portrait\) and \(pointer: coarse\)/);
  assert.match(css, /@media \(pointer: coarse\)\{\s*html\.drive-boot #scroll-guard,body\.drive-mode #scroll-guard\{display:block/s,
    '«запас прокрутки» должен быть только на тач-устройствах');
  assert.match(css, /html\.portal-ui\{--portal-reserve:\d+px\}/, 'нет запаса места до запуска app.js');
  assert.match(css, /#portal-banner\.visible\{display:flex\}/);
  assert.match(css, /#portal-banner\.ios \.portal-open,#portal-banner\.ios \.portal-hint\{display:none\}/);
  assert.match(css, /#drive-overlay\{[^}]*touch-action:none\}/, 'палец не должен прокручивать страницу');
  assert.match(css, /#portal-banner\{[^}]*touch-action:none\}/);
  assert.match(css, /\.portal-open\{[^}]*text-decoration:none\}/);
});
