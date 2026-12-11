/* PiCar Pro — чистая логика веб-панели (без DOM), чтобы её можно было
 * проверять в node (tests/js/panel_core.test.js). Подключается до app.js. */
(function (root) {
  'use strict';

  // Объединение дельты статуса с накопленным состоянием.
  // isDelta=false — пришёл полный статус, он заменяет всё.
  function mergeStatus(base, data, isDelta) {
    if (!isDelta || !base) return Object.assign({}, data);
    return Object.assign(base, data);
  }

  // Задержка переподключения: экспонента 0.5 с .. 10 с с «дрожью» ±30 %,
  // чтобы телефоны не стучались в Pi одновременно после обрыва Wi-Fi.
  function reconnectDelay(attempt, rnd) {
    var base = Math.min(10000, 500 * Math.pow(2, Math.max(0, attempt)));
    var r = (typeof rnd === 'number') ? rnd : Math.random();
    return Math.round(base * (0.7 + 0.6 * r));
  }

  // Направление по вектору смещения джойстика (dx,dy — пиксели, y вниз).
  // Крайние лево/право — тоже steer_* (руль без движения), как A/D.
  function vectorToDir(dx, dy, deadzone) {
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < (deadzone === undefined ? 10 : deadzone)) return 'stop';
    var a = Math.atan2(-dy, dx) * 180 / Math.PI;
    if (a > -22.5 && a <= 22.5) return 'steer_right';
    if (a > 22.5 && a <= 67.5) return 'forward_right';
    if (a > 67.5 && a <= 112.5) return 'forward';
    if (a > 112.5 && a <= 157.5) return 'forward_left';
    if (a > 157.5 || a <= -157.5) return 'steer_left';
    if (a > -157.5 && a <= -112.5) return 'backward_left';
    if (a > -112.5 && a <= -67.5) return 'backward';
    return 'backward_right';
  }

  // Клавиши -> логические кнопки движения (v1.6.0).
  // WASD — колёса (модель «как у автомобиля»: A/D сами по себе только
  // поворачивают руль, машина едет только от W/S). Стрелки отданы камере
  // (см. app.js camKeys) — раньше и WASD, и стрелки вели колёса.
  var KEY_ACTIONS = {
    'w': 'up', 's': 'down', 'a': 'left', 'd': 'right',
    'q': 'spin_left', 'e': 'spin_right'
  };

  function keyAction(key) {
    if (key && key.length === 1) key = key.toLowerCase();
    return KEY_ACTIONS[key] || null;
  }

  // Камера с клавиатуры (v1.6.1): стрелки и I/J/K/L, шаг 5°.
  // Возвращает [dPan, dTilt] — прибавки к текущим углам; null — не камера.
  // Спецификация владельца робота (инверсия убрана):
  //   вверх  = tilt +5   (камера поднимается)
  //   вниз   = tilt -5   (камера опускается)
  //   вправо = pan  -5   (панорама вправо: на этом серво «вправо» = меньше)
  //   влево  = pan  +5
  // (v1.6.0: стрелки отданы камере, но tilt у них был перевёрнут —
  // «вверх» опускал камеру; I/K повторяли ту же ошибку.)
  var CAM_KEYS = {
    'i': [0, 5], 'k': [0, -5], 'j': [5, 0], 'l': [-5, 0],
    'ArrowUp': [0, 5], 'ArrowDown': [0, -5],
    'ArrowLeft': [5, 0], 'ArrowRight': [-5, 0]
  };

  function camKeyDelta(key) {
    return CAM_KEYS[key] || null;
  }

  // Камера с джойстика (v1.6.1): драг в ту же сторону, что стрелки.
  // dx,dy — пиксели от центра (y вниз), r — радиус. Раньше драг вправо
  // увеличивал pan (камера уходила влево), а драг вверх — уменьшал tilt
  // (камера опускалась): оба направления были инвертированы.
  function stickToCam(dx, dy, r) {
    if (!r) return { pan: 90, tilt: 90 };
    return {
      pan: 90 - Math.round(dx / r * 30),
      tilt: 90 - Math.round(dy / r * 30)
    };
  }

  // Камера с джойстика, ШАГОВЫЙ режим (v1.6.10). Раньше положение рычага
  // напрямую задавало угол серво (абсолютно), и камера «прыгала» мгновенно,
  // а рабочий диапазон ±30° не доходил до реальных лимитов. Теперь пока рычаг
  // отклонён за мёртвую зону, камера двигается на step° за каждый тик
  // (как стрелки клавиатуры и стик DS4). nx, ny — отклонение -1..1 (y вниз).
  // Возвращает [dPan, dTilt]; направления — как у camKeyDelta:
  // вправо = pan -step, вверх = tilt +step.
  function stickToCamStep(nx, ny, deadzone, step) {
    var dz = (deadzone === undefined) ? 0.35 : deadzone;
    var st = (step === undefined) ? 5 : step;
    var dPan = nx > dz ? -st : (nx < -dz ? st : 0);
    var dTilt = ny < -dz ? st : (ny > dz ? -st : 0);
    return [dPan, dTilt];
  }

  // Угол внутри лимитов серво (min/max приходят с сервера из SERVO_LIMITS).
  function clampAngle(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  // Набор зажатых логических кнопок -> команда движения.
  // Раньше отпускание ЛЮБОЙ клавиши посылало stop, даже если другая ещё
  // зажата, а W+D не давало диагональ.
  // v1.6.0: A/D без W/S -> steer_left/steer_right (руль без движения),
  // а не дуга вперёд.
  function combineKeys(held) {
    var up = !!held.up, down = !!held.down;
    if (up && down) { up = false; down = false; }
    var left = !!held.left, right = !!held.right;
    if (left && right) { left = false; right = false; }
    if (up || down) {
      var v = up ? 'forward' : 'backward';
      if (left) return v + '_left';
      if (right) return v + '_right';
      return v;
    }
    if (left) return 'steer_left';
    if (right) return 'steer_right';
    if (held.spin_left && !held.spin_right) return 'spin_left';
    if (held.spin_right && !held.spin_left) return 'spin_right';
    return 'stop';
  }

  // Идентификатор устройства (стабилен в пределах вкладки).
  function makeClientId(rnd) {
    var r = rnd || Math.random;
    return 'c' + Math.floor(r() * 0xffffff).toString(36) +
           Math.floor(r() * 0xffffff).toString(36);
  }

  // Состояние плашки «кто управляет».
  function driverState(driver, me) {
    if (!driver) return 'free';
    return driver === me ? 'you' : 'other';
  }

  // ==== v1.6.17: captive portal ============================================
  // Метка ?portal=1 в адресе страницы. Её ставит redirect-сервер порта 80
  // в ответ на проверку связности ОС (network.py), значит страницу открыло
  // окно captive portal — Android «Регистрация в сети», мини-браузер iOS —
  // либо браузер, запущенный из этого окна.
  function hasPortalMark(search) {
    return /(^|[?&])portal=1(?:&|$)/.test(String(search || ''));
  }

  // Где открыта страница: 'android' — системное окно входа на Android
  // (WebView, в UA есть «wv»), 'ios' — мини-браузер Apple (CNA; iPadOS
  // прикидывается Macintosh, но pointer coarse), 'browser' — настоящий
  // браузер (в т.ч. Custom Tabs Android 13+: тот же Chrome, без «wv»).
  function portalKind(ua, coarse) {
    ua = String(ua || '');
    if (/\bwv\b/.test(ua)) return 'android';
    if (/(iPhone|iPod|iPad)/.test(ua)) return 'ios';
    if (coarse && /\bMacintosh\b/.test(ua)) return 'ios';
    return 'browser';
  }

  // Адрес кнопки «Открыть в браузер» в окне портала Android: ссылка с
  // не-http схемой. Системное окно входа (Android 11+) на такую ссылку
  // показывает системную страницу со ссылкой «Игнорировать и открыть
  // браузер»; по ней окно закрывается, а адрес портала открывается в
  // браузере (см. CHANGELOG v1.6.17). hostAndPath — «10.42.0.1:5000/»;
  // fallback — адрес панели для WebView, которые сами разбирают intent://.
  function openInBrowserUrl(hostAndPath, fallbackUrl) {
    return 'intent://' + hostAndPath + '#Intent;scheme=http;S.browser_fallback_url='
      + encodeURIComponent(fallbackUrl) + ';end';
  }

  // Тот же адрес панели с меткой окна портала: страница, открытая в браузере
  // после перехода из окна портала, сразу входит в режим управления.
  function withPortalMark(url) {
    url = String(url || '');
    return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'portal=1';
  }

  // Джойстик на повёрнутом экране (окно портала остаётся портретным, а
  // раскладка управления повёрнута на 90° — см. style.css). clientX/clientY
  // дают смещение пальца в координатах ЭКРАНА; в системе джойстика оси
  // другие: смещение экрана вправо = штрих вверх, вниз = штрих вправо.
  // rotateStick(dx, dy, false) — экран не повёрнут, вектор не меняется.
  // (|| 0 убирает «-0»: он появляется при -dx и мешает сравнению)
  function rotateStick(dx, dy, rotated) {
    return rotated ? [dy || 0, -dx || 0] : [dx, dy];
  }

  var api = {
    mergeStatus: mergeStatus, reconnectDelay: reconnectDelay,
    vectorToDir: vectorToDir, keyAction: keyAction, combineKeys: combineKeys,
    camKeyDelta: camKeyDelta, stickToCam: stickToCam,
    stickToCamStep: stickToCamStep, clampAngle: clampAngle,
    makeClientId: makeClientId, driverState: driverState,
    hasPortalMark: hasPortalMark, portalKind: portalKind,
    openInBrowserUrl: openInBrowserUrl, withPortalMark: withPortalMark,
    rotateStick: rotateStick
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PanelCore = api;
})(typeof window !== 'undefined' ? window : this);
