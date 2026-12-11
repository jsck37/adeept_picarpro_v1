// node --test tests/js/panel_core.test.js
const test = require('node:test');
const assert = require('node:assert');
const C = require('../../picarpro/web/static/panel-core.js');

test('mergeStatus: полный заменяет, дельта дополняет', () => {
  const full = C.mergeStatus(null, {a: 1, b: 2}, false);
  assert.deepStrictEqual(full, {a: 1, b: 2});
  const merged = C.mergeStatus(full, {b: 3, c: 4}, true);
  assert.deepStrictEqual(merged, {a: 1, b: 3, c: 4});
  const replaced = C.mergeStatus(merged, {z: 9}, false);
  assert.deepStrictEqual(replaced, {z: 9});
});

test('reconnectDelay: растёт и ограничена 10 с (с дрожью ±30%)', () => {
  assert.strictEqual(C.reconnectDelay(0, 0.5), 500);
  assert.strictEqual(C.reconnectDelay(1, 0.5), 1000);
  assert.strictEqual(C.reconnectDelay(2, 0.5), 2000);
  assert.ok(C.reconnectDelay(20, 1) <= 13000);
  assert.ok(C.reconnectDelay(20, 0) >= 7000);
});

test('vectorToDir: 8 направлений и мёртвая зона', () => {
  assert.strictEqual(C.vectorToDir(0, -50), 'forward');
  assert.strictEqual(C.vectorToDir(0, 50), 'backward');
  // v1.6.0: крайние лево/право — руль без движения
  assert.strictEqual(C.vectorToDir(-50, 0), 'steer_left');
  assert.strictEqual(C.vectorToDir(50, 0), 'steer_right');
  assert.strictEqual(C.vectorToDir(40, -40), 'forward_right');
  assert.strictEqual(C.vectorToDir(-40, -40), 'forward_left');
  assert.strictEqual(C.vectorToDir(-40, 40), 'backward_left');
  assert.strictEqual(C.vectorToDir(40, 40), 'backward_right');
  assert.strictEqual(C.vectorToDir(3, 3), 'stop');
});

test('combineKeys: A/D без W/S — руль без движения (v1.6.0)', () => {
  assert.strictEqual(C.combineKeys({left: true}), 'steer_left');
  assert.strictEqual(C.combineKeys({right: true}), 'steer_right');
  // с W/S — обычные диагонали
  assert.strictEqual(C.combineKeys({up: true, left: true}), 'forward_left');
  assert.strictEqual(C.combineKeys({down: true, right: true}), 'backward_right');
});

test('combineKeys: диагонали, отмена, отпускание одной из двух', () => {
  assert.strictEqual(C.combineKeys({}), 'stop');
  assert.strictEqual(C.combineKeys({up: true}), 'forward');
  assert.strictEqual(C.combineKeys({up: true, right: true}), 'forward_right');
  assert.strictEqual(C.combineKeys({down: true, left: true}), 'backward_left');
  assert.strictEqual(C.combineKeys({up: true, down: true}), 'stop');
  assert.strictEqual(C.combineKeys({left: true, right: true}), 'stop');
  assert.strictEqual(C.combineKeys({spin_left: true}), 'spin_left');
  assert.strictEqual(C.combineKeys({spin_left: true, spin_right: true}), 'stop');
  // W+D зажаты, D отпустили -> едем вперёд, а не стоп
  const held = {up: true, right: true};
  delete held.right;
  assert.strictEqual(C.combineKeys(held), 'forward');
  // вперёд важнее разворота
  assert.strictEqual(C.combineKeys({up: true, spin_left: true}), 'forward');
});

test('keyAction: регистр; стрелки отданы камере (v1.6.0)', () => {
  assert.strictEqual(C.keyAction('W'), 'up');
  assert.strictEqual(C.keyAction('a'), 'left');
  assert.strictEqual(C.keyAction('Q'), 'spin_left');
  assert.strictEqual(C.keyAction('x'), null);
  // стрелки больше НЕ колёса — ими управляет камера (app.js camKeys)
  assert.strictEqual(C.keyAction('ArrowLeft'), null);
  assert.strictEqual(C.keyAction('ArrowUp'), null);
  assert.strictEqual(C.keyAction('ArrowDown'), null);
  assert.strictEqual(C.keyAction('ArrowRight'), null);
});

test('camKeyDelta: инверсия убрана, спека владельца (v1.6.1)', () => {
  // вверх = tilt +5 (камера поднимается), вниз = tilt -5
  assert.deepStrictEqual(C.camKeyDelta('ArrowUp'), [0, 5]);
  assert.deepStrictEqual(C.camKeyDelta('ArrowDown'), [0, -5]);
  assert.deepStrictEqual(C.camKeyDelta('i'), [0, 5]);
  assert.deepStrictEqual(C.camKeyDelta('k'), [0, -5]);
  // вправо = pan -5 (панорама вправо), влево = pan +5
  assert.deepStrictEqual(C.camKeyDelta('ArrowRight'), [-5, 0]);
  assert.deepStrictEqual(C.camKeyDelta('ArrowLeft'), [5, 0]);
  assert.deepStrictEqual(C.camKeyDelta('l'), [-5, 0]);
  assert.deepStrictEqual(C.camKeyDelta('j'), [5, 0]);
  // не камера
  assert.strictEqual(C.camKeyDelta('w'), null);
  assert.strictEqual(C.camKeyDelta('x'), null);
});

test('stickToCam: драг совпадает со стрелками (v1.6.1)', () => {
  // драг вверх (dy<0) — камера поднимается (tilt > 90)
  const up = C.stickToCam(0, -30, 60);
  assert.strictEqual(up.pan, 90);
  assert.ok(up.tilt > 90, `up.tilt=${up.tilt} должен быть > 90`);
  // драг вниз — опускается
  const down = C.stickToCam(0, 30, 60);
  assert.ok(down.tilt < 90, `down.tilt=${down.tilt} должен быть < 90`);
  // драг вправо — панорама вправо (pan < 90)
  const right = C.stickToCam(30, 0, 60);
  assert.ok(right.pan < 90, `right.pan=${right.pan} должен быть < 90`);
  // драг влево — влево (pan > 90)
  const left = C.stickToCam(-30, 0, 60);
  assert.ok(left.pan > 90, `left.pan=${left.pan} должен быть > 90`);
  // центр — нейтраль
  assert.deepStrictEqual(C.stickToCam(0, 0, 60), { pan: 90, tilt: 90 });
  assert.deepStrictEqual(C.stickToCam(10, -10, 0), { pan: 90, tilt: 90 });
});

test('driverState', () => {
  assert.strictEqual(C.driverState(null, 'me'), 'free');
  assert.strictEqual(C.driverState('me', 'me'), 'you');
  assert.strictEqual(C.driverState('other', 'me'), 'other');
});

test('makeClientId уникален и безопасен для заголовка', () => {
  const a = C.makeClientId(), b = C.makeClientId();
  assert.notStrictEqual(a, b);
  assert.match(a, /^[a-z0-9]{3,30}$/);
});


test('stickToCamStep: шаг 5° в сторону отклонения, мёртвая зона, диагональ', () => {
  const f = C.stickToCamStep;
  assert.deepStrictEqual(f(0, 0), [0, 0]);
  assert.deepStrictEqual(f(0.3, -0.34), [0, 0]);          // внутри мёртвой зоны 0.35
  assert.deepStrictEqual(f(1, 0), [-5, 0]);               // вправо: pan -5
  assert.deepStrictEqual(f(-1, 0), [5, 0]);               // влево: pan +5
  assert.deepStrictEqual(f(0, -1), [0, 5]);               // вверх: tilt +5
  assert.deepStrictEqual(f(0, 1), [0, -5]);               // вниз: tilt -5
  assert.deepStrictEqual(f(0.8, 0.8), [-5, -5]);          // диагональ — обе оси
  assert.deepStrictEqual(f(1, 0, 0.35, 10), [-10, 0]);    // свой шаг
});

test('clampAngle: значение зажимается лимитами', () => {
  assert.strictEqual(C.clampAngle(200, 60, 170), 170);
  assert.strictEqual(C.clampAngle(10, 60, 170), 60);
  assert.strictEqual(C.clampAngle(100, 100, 150), 100);
});

// ---- v1.6.17: окно captive portal и повёрнутая раскладка ----

test('hasPortalMark: метку ставит только параметр portal=1', () => {
  assert.strictEqual(C.hasPortalMark('?portal=1'), true);
  assert.strictEqual(C.hasPortalMark('?portal=1&x=2'), true);
  assert.strictEqual(C.hasPortalMark('?a=1&portal=1'), true);
  assert.strictEqual(C.hasPortalMark('?a=1&portal=1&b=2'), true);
  assert.strictEqual(C.hasPortalMark('?portal=10'), false, 'portal=10 — не метка');
  assert.strictEqual(C.hasPortalMark('?portal=0'), false);
  assert.strictEqual(C.hasPortalMark('?x=portal=1'), false, 'значение другого параметра');
  assert.strictEqual(C.hasPortalMark('?reportal=1'), false);
  assert.strictEqual(C.hasPortalMark(''), false);
  assert.strictEqual(C.hasPortalMark(undefined), false);
  assert.strictEqual(C.hasPortalMark(null), false);
});

test('portalKind: окно Android (wv в UA), мини-браузер Apple или настоящий браузер', () => {
  const webview = 'Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36';
  const chrome = 'Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Mobile Safari/537.36';
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
  const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
  const desktop = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  assert.strictEqual(C.portalKind(webview, true), 'android');
  assert.strictEqual(C.portalKind(webview, false), 'android', 'даже без тача — это WebView');
  assert.strictEqual(C.portalKind(iphone, true), 'ios');
  assert.strictEqual(C.portalKind(ipad, true), 'ios', 'iPadOS прикидывается Macintosh, но pointer coarse');
  assert.strictEqual(C.portalKind(ipad, false), 'browser', 'Macintosh с мышью — десктоп');
  assert.strictEqual(C.portalKind(chrome, true), 'browser', 'Chrome/Custom Tab — тот же движок, но без wv');
  assert.strictEqual(C.portalKind(desktop, false), 'browser');
  assert.strictEqual(C.portalKind('', false), 'browser');
  assert.strictEqual(C.portalKind(undefined, false), 'browser');
});

test('openInBrowserUrl / withPortalMark: intent-ссылка на панель и адрес с меткой окна портала', () => {
  assert.strictEqual(C.openInBrowserUrl('10.42.0.1:5000/', 'http://10.42.0.1:5000/?portal=1'),
    'intent://10.42.0.1:5000/#Intent;scheme=http;S.browser_fallback_url=' +
    'http%3A%2F%2F10.42.0.1%3A5000%2F%3Fportal%3D1;end');
  assert.strictEqual(C.withPortalMark('http://10.42.0.1:5000/'), 'http://10.42.0.1:5000/?portal=1');
  assert.strictEqual(C.withPortalMark('/?a=1'), '/?a=1&portal=1');
  assert.strictEqual(C.withPortalMark(''), '?portal=1');
  assert.strictEqual(C.withPortalMark(null), '?portal=1');
  // для ссылки fallback с меткой разбирается обратно в тот же адрес
  const url = C.openInBrowserUrl('10.42.0.1:5000/', C.withPortalMark('http://10.42.0.1:5000/'));
  const fb = decodeURIComponent(/S\.browser_fallback_url=([^;]+);end$/.exec(url)[1]);
  assert.strictEqual(fb, 'http://10.42.0.1:5000/?portal=1');
});

test('rotateStick: в повёрнутой раскладке экранные оси пересчитываются в оси джойстика', () => {
  assert.deepStrictEqual(C.rotateStick(30, -40, false), [30, -40]);
  assert.deepStrictEqual(C.rotateStick(30, -40, true), [-40, -30]);
  // экранное «вправо» (палец к правому краю портретного окна) = «вверх» = вперёд
  assert.deepStrictEqual(C.rotateStick(40, 0, true), [0, -40]);
  assert.deepStrictEqual(C.rotateStick(0, 40, true), [40, 0]);     // экранное «вниз» = вправо
  assert.deepStrictEqual(C.rotateStick(-40, 0, true), [0, 40]);    // экранное «влево» = назад
  assert.deepStrictEqual(C.rotateStick(0, -40, true), [-40, 0]);  // экранное «вверх» = влево
  assert.strictEqual(C.vectorToDir(...C.rotateStick(40, 0, true), 10), 'forward');
  assert.strictEqual(C.vectorToDir(...C.rotateStick(0, 40, true), 10), 'steer_right');
  assert.strictEqual(C.vectorToDir(...C.rotateStick(-40, 0, true), 10), 'backward');
  assert.strictEqual(C.vectorToDir(...C.rotateStick(0, -40, true), 10), 'steer_left');
  assert.strictEqual(C.vectorToDir(...C.rotateStick(3, 4, true), 10), 'stop', 'мёртвая зона сохраняется');
});
