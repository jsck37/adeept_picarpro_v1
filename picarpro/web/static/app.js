// getElementById вызывается сотни раз за обновление статуса — кэшируем узлы
(function () {
  var cache = {}, orig = document.getElementById.bind(document);
  document.getElementById = function (id) {
    var el = cache[id];
    if (el && el.isConnected) return el;
    el = orig(id);
    if (el) cache[id] = el;
    return el;
  };
})();

// ===================== i18n (v1.6.8) =====================
// Русский — язык по умолчанию, английский — дополнительный.
// Словари лежат отдельными файлами: translate/ru.js и translate/en.js.
var I18N = {
  ru: window.I18N_RU || {},
  en: window.I18N_EN || {},
};
var LANG = 'ru';
try {
  var savedLang = localStorage.getItem('picarpro_lang');
  if (savedLang === 'en' || savedLang === 'ru') LANG = savedLang;
} catch (e) {}

// t('key') -> строка; t('key', {n: 5}) подставляет {n}, {s}, {v} и т.п.
function t(key, params) {
  var dict = I18N[LANG] || I18N.ru;
  var s = dict[key];
  if (s === undefined || s === null) s = I18N.en[key];
  if (s === undefined || s === null) s = key;
  if (params) {
    Object.keys(params).forEach(function (k) {
      s = s.split('{' + k + '}').join(String(params[k]));
    });
  }
  return s;
}

// Склонение: tn('console_lines', 21) -> ключ console_lines_one / _few, иначе
// console_lines_fmt. ru: 1, 21 -> one; 2-4, 22-24 -> few; остальное (в т.ч. 11-14) -> fmt.
// en: только 1 -> one. Нет нужной формы в словаре — берём _fmt.
function tn(base, n, params) {
  var form = 'fmt', m10 = n % 10, m100 = n % 100;
  if (LANG === 'ru') {
    if (m10 === 1 && m100 !== 11) form = 'one';
    else if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) form = 'few';
  } else if (n === 1) {
    form = 'one';
  }
  var key = base + '_' + form;
  if (form !== 'fmt' && I18N[LANG] && I18N[LANG][key] === undefined) key = base + '_fmt';
  var p = {n: n};
  if (params) Object.keys(params).forEach(function (k) { p[k] = params[k]; });
  return t(key, p);
}

// Сообщения сервера приходят по-английски (commands.py, app.py, missions.py,
// bluetooth.py). Здесь они сопоставляются ключам словаря, чтобы интерфейс на
// русском не показывал английские ошибки. Неизвестное сообщение — как есть.
var SERVER_MSG = [
  [/^Controlled by another device/i, 'toast_not_driver'],
  [/^Unauthorized/i, 'err_unauthorized'],
  [/^Invalid JSON/i, 'err_invalid_json'],
  [/^(JSON )?object expected/i, 'err_object_expected'],
  [/^bad dir: (.*)$/i, 'err_bad_dir_fmt'],
  [/^Unknown mode: (.*)$/i, 'err_unknown_mode_fmt'],
  [/^Camera not available/i, 'err_camera_unavailable'],
  [/^Autonomous controller not available/i, 'err_auto_unavailable'],
  [/^motors not available/i, 'err_motors_unavailable'],
  [/^file required/i, 'err_file_required'],
  [/^Bad path/i, 'err_bad_path'],
  [/^(Valid )?MAC( address)? required/i, 'err_mac_required'],
  [/^Invalid MAC/i, 'err_invalid_mac'],
  [/^No saved gamepad MAC/i, 'err_no_saved_mac'],
  [/^update failed: (.*)$/i, 'err_update_failed_fmt'],
  [/^mission not found/i, 'err_mission_not_found'],
  [/^mission is running/i, 'err_mission_running'],
  [/^mission too long/i, 'err_mission_too_long'],
  [/^built-in mission cannot be/i, 'err_mission_builtin'],
  [/^bad name \(/i, 'err_mission_bad_name'],
  [/^not recording/i, 'err_not_recording'],
  [/^no recorded path/i, 'err_no_recorded_path'],
  [/^stop recording first/i, 'err_stop_recording_first'],
  [/^No Bluetooth adapter/i, 'bt_err_no_adapter'],
  [/^Controller is not paired/i, 'bt_err_not_paired'],
  [/^Controller not found/i, 'bt_err_not_found'],
  [/^Stored pairing is invalid/i, 'bt_err_stale_pairing'],
  [/^Paired, but the controller did not connect/i, 'bt_err_paired_no_connect'],
  [/^Paired, but connection failed/i, 'bt_err_paired_failed'],
  [/^Paired and connected to (.*)$/i, 'bt_ok_paired_fmt'],
  [/^Already connected to (.*)$/i, 'bt_ok_already_fmt'],
  [/^Connected to (.*)$/i, 'bt_ok_connected_fmt'],
  [/^Connection failed/i, 'toast_conn_failed'],
];
// srvMsg(строка | ответ сервера) -> строка на языке интерфейса
function srvMsg(src) {
  if (src && typeof src === 'object') {
    if (src.code === 'module_not_found') {
      var mn = t('mod_name_' + src.module);
      return t('toast_module_missing_fmt', {s: mn === 'mod_name_' + src.module ? (src.module || '?') : mn});
    }
    if (src.code === 'not_driver') return t('toast_not_driver');
    src = src.message || src.error || '';
  }
  src = String(src || '');
  for (var i = 0; i < SERVER_MSG.length; i++) {
    var m = SERVER_MSG[i][0].exec(src);
    if (m) return t(SERVER_MSG[i][1], {s: m[1] === undefined ? '' : m[1]});
  }
  return src;
}
// Встроенные миссии (square, zigzag…) показываем по-русски; свои — как назвал пользователь
function missionLabel(name) {
  var k = 'mission_name_' + name;
  var s = t(k);
  return s === k ? name : s;
}

function applyI18n() {
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-i18n]').forEach(function (el) {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-title]').forEach(function (el) {
    el.title = t(el.dataset.i18nTitle);
  });
  document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
  syncThemeBtn();
  updateDynamicLabels();
  buildServoGrid();   // имена серво переведённые
}

// Динамические надписи, которые JS расставляет по ходу работы
function updateDynamicLabels() {
  var jl = document.getElementById('joystick-label');
  var fjl = document.getElementById('fs-joystick-label');
  var defWheels = t('joy_wheels_default');
  if (jl && !(wheelsStick && wheelsStick.active())) jl.textContent = defWheels;
  if (fjl && !(fsWheelsStick && fsWheelsStick.active())) fjl.textContent = defWheels;
  var cl = document.getElementById('cam-joystick-label');
  var fcl = document.getElementById('fs-cam-joystick-label');
  var defCam = t('joy_cam_default');
  if (cl && !(camStick && camStick.active())) cl.textContent = defCam;
  if (fcl && !(fsCamStick && fsCamStick.active())) fcl.textContent = defCam;
  setDriver(currentDriver);
  updateCraneArmUI();
  updateCraneGripUI();
  setPortedMode('push', portedModes.push.active);
  var lStat = document.getElementById('blinker-left-status');
  if (lStat && hlLeftSignal !== undefined) refreshBlinkerText('left');
  var rStat = document.getElementById('blinker-right-status');
  if (rStat && hlRightSignal !== undefined) refreshBlinkerText('right');
  var countEl = document.getElementById('console-line-count');
  if (countEl) {
    var out = document.getElementById('console-output');
    var n = out ? out.children.length : 0;
    countEl.textContent = tn('console_lines', n);
  }
  // v1.6.17: тексты плашки окна портала — на текущем языке; высота плашки
  // могла измениться (длиннее строки) — пересчитываем запас места
  updatePortalTexts();
  syncLedUI();
  syncCvUI();
  syncPortalReserve();
}

// Переключатель темы (светлая/тёмная). Логика хранения — в theme.js (грузится в <head>).
function syncThemeBtn() {
  var b = document.getElementById('theme-btn');
  if (!b) return;
  var th = window.PicarTheme ? window.PicarTheme.get()
    : (document.documentElement.getAttribute('data-theme') || 'light');
  b.dataset.theme = th;
  b.title = t(th === 'dark' ? 'theme_to_light' : 'theme_to_dark');
  b.setAttribute('aria-label', t('theme_toggle'));
}
function toggleTheme() {
  if (window.PicarTheme) window.PicarTheme.toggle();
  else {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
  }
  syncThemeBtn();
}
var themeBtnEl = document.getElementById('theme-btn');
if (themeBtnEl) themeBtnEl.addEventListener('click', toggleTheme);

function setLang(l) {
  LANG = l;
  try { localStorage.setItem('picarpro_lang', l); } catch (e) {}
  var ruBtn = document.getElementById('lang-ru');
  var enBtn = document.getElementById('lang-en');
  if (ruBtn) ruBtn.classList.toggle('active', l === 'ru');
  if (enBtn) enBtn.classList.toggle('active', l === 'en');
  applyI18n();
}

// Идентификатор этого устройства (вкладки) для арбитража управления
var CLIENT_ID = (function () {
  var k = 'picarpro_cid';
  try {
    var v = sessionStorage.getItem(k);
    if (!v) { v = PanelCore.makeClientId(); sessionStorage.setItem(k, v); }
    return v;
  } catch (e) { return PanelCore.makeClientId(); }
})();
var currentDriver = null;
var wsAttempt = 0;
var statusPending = null;   // статус, накопленный пока вкладка скрыта

// v1.6.8: каналы 3 и 4 убраны — на этой сборке не используются
// (канал 4 — локоть/резерв, канал 3 — резерв; см. config.py).
var servoDefs = [
  { id: 0, nameKey: 'servo_0', min: 30, max: 150, init: 90 },
  { id: 1, nameKey: 'servo_1', min: 0,  max: 180, init: 90 },
  { id: 2, nameKey: 'servo_2', min: 60, max: 170, init: 90 },
  // Клешня: наклон — канал 5, захват — канал 6.
  { id: 5, nameKey: 'servo_5', min: 100, max: 150, init: 135 },
  { id: 6, nameKey: 'servo_6', min: 100, max: 180, init: 100 },
];
// Лимиты синхронизируются с сервера (config.py SERVO_LIMITS) — только чтение.

var hlMainOn = false;
var hlSideOn = false;
var hlLeftSignal = false;
var hlRightSignal = false;
var currentLedMode = 'off';
// v1.6.17: текущий CV-режим — единственный источник для карточки «Компьютерное
// зрение», бейджа и быстрой кнопки «YOLO» (обновляется статусом по WS)
var currentCvMode = 'none';
var lastSentDir = 'stop';
var moveThrottle = 0;
var craneArmClosed = false;
var craneGripPosition = 'mid';
var logCounts = { info: 0, warn: 0, error: 0, debug: 0 };
var logFilters = { info: true, warn: true, error: true, debug: true };
var logSortMode = 'time';
var consoleAutoScroll = true;
var hw = {
  motors: false, servos: false, leds: false, buzzer: false,
  switches: false, ultrasonic: false, mpu6050: false,
  oled: false, camera: false, autonomous: false, crane: false,
  ds4: false, voice: false,
};
var ws = null;
var wsReconnectTimer = null;
var usePolling = false;
var pollTimer = null;

// ---- токен-авторизация (если задана на сервере) ----
function getToken() {
  return localStorage.getItem('picarpro_token') || '';
}
function setToken(t_) {
  if (t_) localStorage.setItem('picarpro_token', t_);
  else localStorage.removeItem('picarpro_token');
}
function authHeaders() {
  var h = {'Content-Type': 'application/json', 'X-Client-Id': CLIENT_ID};
  var tok = getToken();
  if (tok) h['X-Auth-Token'] = tok;
  return h;
}
function handleUnauthorized() {
  var tok = prompt(t('auth_prompt'));
  if (tok !== null) { setToken(tok.trim()); location.reload(); }
}

function toast(msg, type) {
  type = type || 'info';
  var container = document.getElementById('toast-container');
  var el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(function() {
    el.style.animation = 'toast-out .3s ease forwards';
    setTimeout(function() { el.remove(); }, 300);
  }, 3000);
}

function hexToRgb(hex) {
  return [parseInt(hex.slice(1,3),16), parseInt(hex.slice(3,5),16), parseInt(hex.slice(5,7),16)];
}

var lastWebActive = 0;
function sendCommand(cmd, params) {
  params = params || {};
  if (cmd === 'move' || cmd === 'speed') {
    // web_active — не чаще раза в 10 с (раньше улетал с КАЖДЫМ move:
    // двойной спам по WS при драге джойстика)
    var nowWa = Date.now();
    if (nowWa - lastWebActive > 10000) {
      lastWebActive = nowWa;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({cmd: 'web_active', params: {active: true}}));
      }
    }
  }
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({cmd: cmd, params: params}));
  } else {
    var urlMap = {
      'move': '/cmd/move', 'speed': '/cmd/speed', 'servo': '/cmd/servo',
      'led': '/cmd/led', 'buzzer': '/cmd/buzzer',
      'buzzer_stop': '/cmd/buzzer_stop',
      'cv_mode': '/cmd/cv_mode', 'auto': '/cmd/auto', 'crane': '/cmd/crane',
      'voice': '/cmd/voice', 'headlight': '/cmd/headlight', 'blinker': '/cmd/blinker',
      'side_lights': '/cmd/side_lights',
      'hand_color': '/cmd/hand_color', 'servo_get_limits': '/cmd/servo_get_limits',
      'i2c_scan': '/cmd/i2c_scan',
      'web_active': '/cmd/web_active', 'clear_log': '/cmd/clear_log',
      'steady': '/cmd/steady', 'battery': '/cmd/battery',
      'push': '/cmd/push', 'yolo_status': '/cmd/yolo_status',
      'mission': '/cmd/mission', 'estop': '/cmd/estop', 'take_control': '/cmd/take_control',
      'release_control': '/cmd/release_control',
    };
    var url = urlMap[cmd];
    if (url) {
      fetch(url, { method: 'POST', headers: authHeaders(), body: JSON.stringify(params) })
        .then(function(r) {
          if (r.status === 401) { handleUnauthorized(); return null; }
          return r.json();
        })
        .then(function(m) { handleResponse(m); })
        .catch(function() {});
    }
  }
}

document.querySelectorAll('.collapsible-header').forEach(function(header) {
  header.addEventListener('click', function() {
    var targetId = header.dataset.target;
    if (!targetId) return;
    var body = document.getElementById(targetId);
    if (!body) return;
    header.classList.toggle('open');
    body.classList.toggle('open');
    saveCollapsed();
  });
});

// Состояние свёрнутых блоков помним (на телефоне иначе каждый раз листать
// видео, режимы и геймпад до нужного).
var COLLAPSE_KEY = 'picarpro_collapsed';
function saveCollapsed() {
  try {
    var closed = [];
    document.querySelectorAll('.collapsible-header[data-target]').forEach(function(h) {
      if (!h.classList.contains('open')) closed.push(h.dataset.target);
    });
    localStorage.setItem(COLLAPSE_KEY, JSON.stringify(closed));
  } catch (e) {}
}
function restoreCollapsed() {
  var closed = null;
  try { closed = JSON.parse(localStorage.getItem(COLLAPSE_KEY) || 'null'); } catch (e) {}
  if (closed === null && window.innerWidth <= 700) {
    // первый запуск на телефоне: оставляем видео, режимы и движение,
    // остальное свёрнуто
    closed = ['ds4-body', 'voice-body', 'servo-body', 'mpu-body', 'hl-body',
              'led-body', 'buzzer-body', 'cv-body'];
  }
  (closed || []).forEach(function(id) {
    var body = document.getElementById(id);
    var head = document.querySelector('.collapsible-header[data-target="' + id + '"]');
    if (body && head) { body.classList.remove('open'); head.classList.remove('open'); }
  });
}

document.querySelectorAll('.tab-btn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    document.querySelectorAll('.tab-btn').forEach(function(b) { b.classList.remove('active'); });
    btn.classList.add('active');
    document.querySelectorAll('.tab-content').forEach(function(c) { c.classList.remove('active'); });
    document.getElementById('content-' + btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'console') {
      // очистка + перезагрузка истории: DOM консоли не растёт бесконечно
      var out = document.getElementById('console-output');
      if (out) out.innerHTML = '';
      fetchConsoleHistory();
    }
    updateVideoFeed();
  });
});

// ---- видео: пауза MJPEG-потока, когда он не виден (главный тормоз
// телефонов — декодирование 15 fps JPEG в фоне) --------------------
var FEED_URL = '/video_feed';
// Заглушки строятся на текущем языке (раньше были «Video paused» / «No Camera Feed»
// по-английски). Текст экранируем: в словаре могут быть & < >.
function feedPlaceholder(textKey) {
  var txt = t(textKey).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480">' +
    '<rect fill="#1a1a1a" width="640" height="480"/>' +
    '<text x="50%" y="50%" fill="#8a8f98" font-family="system-ui,Segoe UI,Roboto,Arial,sans-serif" font-size="20" text-anchor="middle" dy=".3em">' +
    txt + '</text></svg>');
}
function feedOff() { return feedPlaceholder('video_paused'); }
function updateVideoFeed() {
  var img = document.getElementById('camera-feed');
  if (!img) return;
  var controlTab = document.getElementById('content-control');
  // в полноэкранном режиме поток нужен всегда (не только на вкладке Control)
  var driveMode = document.body.classList.contains('drive-mode');
  var visible = (controlTab && controlTab.classList.contains('active') && !document.hidden) || driveMode;
  var want = visible ? FEED_URL : feedOff();
  if (img.dataset.feedState !== want) {
    img.dataset.feedState = want;
    img.src = want;
  }
}
document.addEventListener('visibilitychange', updateVideoFeed);
(function () {
  var img = document.getElementById('camera-feed');
  if (!img) return;
  img.addEventListener('error', function () {
    if (img.dataset.feedState === FEED_URL) {      // упал именно живой поток
      img.dataset.feedState = 'error';
      img.src = feedPlaceholder('no_camera_feed');
    }
  });
})();

function toggleHwSection(cardId, tagId, available) {
  var tagEl = document.getElementById(tagId);
  if (!tagEl) return;
  if (available) {
    tagEl.style.display = 'none';
    if (cardId) {
      var card = document.getElementById(cardId);
      if (card) card.classList.remove('hw-missing');
    }
    if (!cardId) {
      var parentCard = tagEl.closest('.card');
      if (parentCard) parentCard.classList.remove('hw-missing');
    }
  } else {
    tagEl.style.display = '';
    if (cardId) {
      var card = document.getElementById(cardId);
      if (card) card.classList.add('hw-missing');
    }
    if (!cardId) {
      var parentCard = tagEl.closest('.card');
      if (parentCard) parentCard.classList.add('hw-missing');
    }
  }
}

// v1.6.9: проверка «Module not found» вернулась для окон MPU6050, DS4,
// Миссий, CV и Autonomous. Флаг, которого нет в ответе (старый сервер),
// считается «модуль есть», чтобы не блокировать панель зря.
function hwFlag(key) { return hw[key] !== false; }
function updateHardwareUI(hardwareStatus) {
  if (!hardwareStatus) return;
  hw = hardwareStatus;
  toggleHwSection('card-mpu', 'mpu-missing-tag', hw.mpu6050 === true);
  toggleHwSection('card-ds4', 'ds4-missing-tag', hwFlag('ds4_found'));
  toggleHwSection('card-missions', 'missions-missing-tag', hwFlag('missions'));
  toggleHwSection('card-cv', 'cv-missing-tag', hwFlag('cv'));
  toggleHwSection('card-autonomous', 'auto-missing-tag', hwFlag('autonomous'));
  toggleHwSection(null, 'servo-missing-tag', hw.servos);
  toggleHwSection('card-headlights', 'hl-missing-tag', hw.switches);
  toggleHwSection('card-led', 'led-missing-tag', hw.leds);
  toggleHwSection('card-buzzer', 'buzzer-missing-tag', hw.buzzer);
  toggleHwSection(null, 'claw-missing-tag', hw.crane);
  toggleHwSection('card-voice', 'voice-missing-tag', hw.voice);
}

var lastNotDriverToast = 0;
function setDriver(driver) {
  currentDriver = driver || null;
  var st = PanelCore.driverState(currentDriver, CLIENT_ID);
  var chip = document.getElementById('driver-chip');
  if (chip) {
    chip.dataset.state = st;
    chip.textContent = st === 'you' ? t('driver_chip_you')
      : (st === 'other' ? t('driver_chip_other') : t('driver_chip_free'));
  }
  document.body.classList.toggle('not-driver', st === 'other');
}

function handleResponse(m) {
  if (!m) return;
  if (m.driver !== undefined) setDriver(m.driver);
  if (m.missions) renderMissionList(m.missions);
  if (m.cmd === 'mission' && m.ok !== false) {
    renderMissionStatus(m);
    if (m.action === 'save' || m.action === 'delete' || m.saved) refreshMissions();
  }
  if (m.code === 'not_driver') {
    var now = Date.now();
    if (now - lastNotDriverToast > 3000) {   // не спамим при драге джойстика
      lastNotDriverToast = now;
      toast(t('toast_not_driver'), 'error');
    }
    return;
  }
  if (m.error) toast(srvMsg(m), 'error');
  if (m.interrupted_auto) toast(t('toast_interrupted'), 'info');
  if (m.cmd === 'servo_get_limits' && m.ok) applyServoLimits(m.limits);
}

// Статус: пока вкладка скрыта — копим, применяем одним разом при возврате
function onStatus(data, isDelta) {
  if (document.hidden) {
    statusPending = PanelCore.mergeStatus(statusPending, data, isDelta && !!statusPending);
    return;
  }
  updateStatus(data);
}
function flushPendingStatus() {
  if (statusPending && !document.hidden) {
    var d = statusPending; statusPending = null;
    updateStatus(d);
  }
}

function isPanelVisible() {
  var c = document.getElementById('content-control');
  return !document.hidden && !!c && c.classList.contains('active');
}
var lastReportedVisible = null;
function reportView() {
  var v = isPanelVisible();
  if (v === lastReportedVisible) return;
  lastReportedVisible = v;
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({cmd: 'view', params: {visible: v}}));
  }
}

function scheduleReconnect() {
  if (wsReconnectTimer) return;
  var delay = PanelCore.reconnectDelay(wsAttempt++);
  wsReconnectTimer = setTimeout(function() { wsReconnectTimer = null; wsConnect(); }, delay);
}
function reconnectNow() {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  if (wsReconnectTimer) { clearTimeout(wsReconnectTimer); wsReconnectTimer = null; }
  wsConnect();
}
window.addEventListener('online', reconnectNow);

function wsConnect() {
  if (wsReconnectTimer) { clearTimeout(wsReconnectTimer); wsReconnectTimer = null; }
  var wsHost = location.hostname;
  var wsPort = 8888;
  var token = getToken();
  var url = 'ws://' + wsHost + ':' + wsPort + (token ? ('/?token=' + encodeURIComponent(token)) : '');
  try {
    ws = new WebSocket(url);
    ws.onopen = function() {
      wsAttempt = 0;
      document.getElementById('connection-dot').classList.remove('offline');
      usePolling = false;
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      lastReportedVisible = null;
      // представляемся: id устройства для арбитража + видима ли панель
      ws.send(JSON.stringify({cmd: 'hello', params: {id: CLIENT_ID, visible: isPanelVisible()}}));
      lastReportedVisible = isPanelVisible();
      refreshMissions();
    };
    ws.onmessage = function(e) {
      try {
        var data = JSON.parse(e.data);
        var msgType = data.type || '';
        var msgData = data.data || {};
        if (msgType === 'auth_required') {
          handleUnauthorized();
          ws.close();
        }
        else if (msgType === 'status') onStatus(msgData, !!data.delta);
        else if (msgType === 'log') appendConsoleLine(data.text, data.ts);
        else if (msgType === 'log_history') {
          if (data.lines && data.lines.length) {
            data.lines.forEach(function(item) { appendConsoleLine(item[1], item[0]); });
          }
        }
        else if (msgType === 'response') handleResponse(msgData);
      } catch(err) {}
    };
    ws.onclose = function() {
      document.getElementById('connection-dot').classList.add('offline');
      // экспоненциальная пауза вместо фиксированных 3 с
      scheduleReconnect();
      if (!usePolling) { usePolling = true; startPolling(); }
    };
    ws.onerror = function() { ws.close(); };
  } catch(e) { usePolling = true; startPolling(); scheduleReconnect(); }
}

function startPolling() {
  if (pollTimer) return;
  function poll() {
    fetch('/api/status', { headers: (function(){ var h = {}; var tok = getToken(); if (tok) h['X-Auth-Token'] = tok; return h; })() })
      .then(function(r) {
        if (r.status === 401) { handleUnauthorized(); throw new Error('unauthorized'); }
        return r.json();
      })
      .then(function(d) { updateStatus(d); })
      .catch(function() {});
  }
  poll();
  pollTimer = setInterval(poll, 1500);
}

function fetchConsoleHistory() {
  fetch('/api/logs', { headers: (function(){ var h = {}; var tok = getToken(); if (tok) h['X-Auth-Token'] = tok; return h; })() })
    .then(function(r) { return r.json(); }).then(function(d) {
    if (d.lines) {
      // только последние 250 строк — на телефоне 800 DOM-узлов тормозят
      d.lines.slice(-CONSOLE_HISTORY_LINES)
        .forEach(function(item) { appendConsoleLine(item[1], item[0]); });
    }
  }).catch(function() {});
}

var firstStatus = true;
// Радар (v1.6.10, переписан). Сервер шлёт точки {angle, distance, clear, age}
// и сектор скана (radar_sector). Рисуем: веер, свободное пространство (заливка
// по профилю дистанций), препятствия — красные (старые точки блёкнут),
// «нет эха» — зелёные кольца на внешней дуге, луч текущего угла скана и, в
// режиме «Лабиринт», стрелку выбранного направления + текст решения.
var RADAR_MAX_CM = 200;       // ULTRASONIC_MAX_DISTANCE (м) * 100
var RADAR_SECTOR_DEG = 75;    // уточняется из status.radar_sector
var RADAR_AGE_FADE_S = 12;    // точки старше — бледнеют
var currentAutoMode = 'none';
var lastAutoInfo = {};
function drawRadar(points, offline, info) {
  var cv = document.getElementById('radar-canvas');
  if (!cv || !cv.getContext) return;
  var ctx = cv.getContext('2d');
  var W = cv.width, H = cv.height;
  var cx = W / 2, cy = H - 20, R = H - 44;
  var sector = RADAR_SECTOR_DEG * Math.PI / 180;
  function pt(angleDeg, cm) {       // угол: влево > 0 -> на канве левее центра
    var a = -angleDeg * Math.PI / 180;
    var r = R * Math.min(cm, RADAR_MAX_CM) / RADAR_MAX_CM;
    return [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
  }
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0b1a10';
  ctx.fillRect(0, 0, W, H);
  var pts = (points || []).filter(function(p) {
    return p && p.distance !== null && p.distance !== undefined && p.distance > 0;
  });
  // свободное пространство: многоугольник «центр -> дальность по каждому углу»
  if (pts.length > 1) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    pts.forEach(function(p) { var q = pt(p.angle || 0, p.distance); ctx.lineTo(q[0], q[1]); });
    ctx.closePath();
    ctx.fillStyle = 'rgba(80,200,120,0.12)';
    ctx.fill();
  }
  // дуги дальности 50/100/150/200 см с подписями
  ctx.strokeStyle = 'rgba(80,200,120,0.35)';
  ctx.fillStyle = 'rgba(160,230,180,0.55)';
  ctx.font = '9px sans-serif';
  ctx.textAlign = 'left';
  ctx.lineWidth = 1;
  [50, 100, 150, 200].forEach(function(cm) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * cm / RADAR_MAX_CM, -Math.PI / 2 - sector, -Math.PI / 2 + sector);
    ctx.stroke();
    ctx.fillText(cm, cx + 3, cy - R * cm / RADAR_MAX_CM + 9);
  });
  // границы сектора и центральный луч
  [-1, 0, 1].forEach(function(k) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(k * sector) * R, cy - Math.cos(k * sector) * R);
    ctx.strokeStyle = k === 0 ? 'rgba(80,200,120,0.5)' : 'rgba(80,200,120,0.35)';
    ctx.stroke();
  });
  // точки: препятствия — красные (чем старше, тем бледнее), «нет эха» — кольцо
  pts.forEach(function(p) {
    var q = pt(p.angle || 0, p.distance);
    var fade = Math.max(0.25, 1 - (p.age || 0) / RADAR_AGE_FADE_S);
    if (p.clear) {
      ctx.strokeStyle = 'rgba(80,200,120,' + (0.7 * fade).toFixed(2) + ')';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(q[0], q[1], 2.5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255,82,82,' + fade.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(q[0], q[1], 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  info = info || {};
  // луч текущего угла датчика (идёт скан)
  if (info.radar_angle !== undefined && currentAutoMode !== 'none') {
    var tip = pt(info.radar_angle, RADAR_MAX_CM);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(tip[0], tip[1]);
    ctx.stroke();
  }
  // лабиринт: куда решил ехать/поворачивать + текст состояния
  if (currentAutoMode === 'mazeExit' && info.target_angle !== undefined && info.target_angle !== null
      && (info.state === 'forward' || info.state === 'turn_primary' || info.state === 'turn_secondary')) {
    var a0 = pt(info.target_angle, 20), a1 = pt(info.target_angle, 110);
    ctx.strokeStyle = '#ffd54f';
    ctx.fillStyle = '#ffd54f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a0[0], a0[1]);
    ctx.lineTo(a1[0], a1[1]);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(a1[0], a1[1], 4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (currentAutoMode === 'mazeExit' && info.state) {
    ctx.fillStyle = (info.state === 'exit' || info.state === 'finish_line') ? '#69f0ae' : '#ffd54f';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(t('maze_state_' + info.state), 6, 14);
  }
  // корпус робота
  ctx.fillStyle = '#4caf50';
  ctx.fillRect(cx - 5, cy - 3, 10, 6);
  if (offline) {
    ctx.fillStyle = '#ffb74d';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t('radar_offline'), cx, 16);
  }
}

// Подпись активного CV-режима на бейдже поверх видео
var CV_LABEL_KEYS = {
  findlineCV: 'cv_label_line', trackHand: 'cv_label_hand',
  findColor: 'cv_label_color', watchDog: 'cv_label_watchdog',
  yoloSeg: 'cv_label_yolo_seg',
};
function setCvBadge(mode) {
  var badge = document.getElementById('cv-badge');
  if (!badge) return;
  if (mode && mode !== 'none') {
    var key = CV_LABEL_KEYS[mode];
    badge.textContent = t('cv_badge_prefix') + (key ? t(key) : mode);
    badge.classList.add('visible');
  } else {
    badge.classList.remove('visible');
  }
}

function updateStatus(d) {
  if (!d) return;
  if ('driver' in d) setDriver(d.driver);
  if (d.mission) renderMissionStatus(d.mission);
  // v1.6.13: «Устройства» — счётчик точки доступа (реально подключённые
  // телефоны/ПК по iw/dnsmasq/arp); если hotspot не считается — вкладки UI
  if (d.hotspot_clients !== undefined && d.hotspot_clients !== null) {
    document.getElementById('sb-clients').textContent = d.hotspot_clients;
  } else if (d.clients !== undefined) {
    document.getElementById('sb-clients').textContent = d.clients;
  }
  if (d.cpu_temp !== undefined) document.getElementById('sb-cpu-temp').textContent = d.cpu_temp + '\u00B0C';
  if (d.cpu_usage !== undefined) document.getElementById('sb-cpu-usage').textContent = d.cpu_usage + '%';
  if (d.ram_percent !== undefined || d.ram) {
    var ramText;
    if (d.ram && d.ram.used_mb !== undefined) {
      ramText = d.ram.used_mb + '/' + d.ram.total_mb + 'M ' + d.ram.percent + '%';
    } else {
      ramText = d.ram_percent + '%';
    }
    document.getElementById('sb-ram').textContent = ramText;
  }
  if (d.distance !== undefined) document.getElementById('sb-distance').textContent = d.distance + 'cm';
  // v1.6.5: скорость в панели — фактическая: удержание L2/R2 (турбо) = 100 %,
  // геймпад без турбо = его текущая скорость хода, иначе ползунок веб-панели
  var spdEl = document.getElementById('sb-speed');
  var pad = d.ds4;
  if (pad && pad.connected && pad.turbo) {
    spdEl.textContent = '100%';
    spdEl.classList.add('turbo');
  } else if (pad && pad.connected && pad.drive_speed > 0) {
    spdEl.textContent = pad.drive_speed + '%';
    spdEl.classList.remove('turbo');
  } else if (d.speed !== undefined) {
    spdEl.textContent = d.speed + '%';
    spdEl.classList.remove('turbo');
  }
  if (d.auto_mode !== undefined) currentAutoMode = d.auto_mode;
  if (d.radar_sector) RADAR_SECTOR_DEG = d.radar_sector;
  if (d.auto_info !== undefined) lastAutoInfo = d.auto_info || {};
  var radarMode = currentAutoMode === 'radarScan' || currentAutoMode === 'mazeExit';
  var radarBox = document.getElementById('radar-box');
  if (radarBox) radarBox.style.display = radarMode ? 'block' : 'none';
  if (d.radar_data) drawRadar(d.radar_data, d.ultra_ok === false, lastAutoInfo);
  else if (radarMode) drawRadar([], d.ultra_ok === false, lastAutoInfo);
  if (d.hw) {
    updateHardwareUI(d.hw);
    if (firstStatus) { firstStatus = false; }
  }
  if (d.servo_limits) {
    applyServoLimits(d.servo_limits);
  }
  // синхронизация углов с сервера (когда поле не в фокусе)
  if (d.servo_angles && Array.isArray(d.servo_angles)) {
    d.servo_angles.forEach(function(ang, sid) {
      var def = servoDefById(sid);
      if (!def || ang === null || ang === undefined) return;
      // v1.6.10: def.cur — единственный источник «текущего угла» и для
      // степперов, и для джойстика/стрелок камеры, поэтому он обновляется
      // всегда (раньше — только если на странице есть поле ввода), иначе
      // после режима «Рука» шаги камеры начинались с устаревшего угла.
      var changed = Math.abs((def.cur || 0) - ang) >= 1;
      if (!changed) return;
      def.cur = ang;
      var inp = document.querySelector('input.servo-angle-input[data-servo="' + sid + '"]');
      if (inp && document.activeElement !== inp) inp.value = ang;
      var val = document.querySelector('label .val[data-servo-val="' + sid + '"]');
      if (val) val.textContent = ang + '\u00B0';
    });
  }
  // статус Push Mode (толчок препятствий клешнёй по HC-SR04)
  if (d.push && d.push.active !== undefined) {
    setPortedMode('push', d.push.active);
  }
  var mpu = d.mpu6050;
  if (!('mpu6050' in d)) {
    // поле не менялось — оставляем показания как есть
  } else if (mpu) {
    document.getElementById('sb-imu').textContent = 'R:' + mpu.roll + '\u00B0 P:' + mpu.pitch + '\u00B0';
    document.getElementById('mpu-ax').textContent = mpu.accel.x.toFixed(3);
    document.getElementById('mpu-ay').textContent = mpu.accel.y.toFixed(3);
    document.getElementById('mpu-az').textContent = mpu.accel.z.toFixed(3);
    document.getElementById('mpu-gx').textContent = mpu.gyro.x.toFixed(1);
    document.getElementById('mpu-gy').textContent = mpu.gyro.y.toFixed(1);
    document.getElementById('mpu-gz').textContent = mpu.gyro.z.toFixed(1);
    document.getElementById('mpu-roll').textContent = mpu.roll.toFixed(1);
    document.getElementById('mpu-pitch').textContent = mpu.pitch.toFixed(1);
  } else {
    document.getElementById('sb-imu').textContent = 'N/A';
  }
  if (!('ir_left' in d)) {
    // не менялось
  } else if (d.ir_left !== undefined && d.ir_left !== null) {
    setIrVal('ir-left-val', d.ir_left);
  } else {
    setIrVal('ir-left-val', null);
  }
  if (!('ir_middle' in d)) {
    // не менялось
  } else if (d.ir_middle !== undefined && d.ir_middle !== null) {
    setIrVal('ir-middle-val', d.ir_middle);
  } else {
    setIrVal('ir-middle-val', null);
  }
  if (!('ir_right' in d)) {
    // не менялось
  } else if (d.ir_right !== undefined && d.ir_right !== null) {
    setIrVal('ir-right-val', d.ir_right);
  } else {
    setIrVal('ir-right-val', null);
  }
  var lvBanner = document.getElementById('low-voltage-banner');
  if (lvBanner && 'low_voltage' in d) lvBanner.style.display = d.low_voltage ? 'block' : 'none';
  var bat = d.battery;
  var batItem = document.getElementById('sb-battery-item');
  if (batItem && 'battery' in d) {
    if (bat && bat.adc && bat.percent !== null && bat.percent !== undefined) {
      batItem.style.display = '';
      var batEl = document.getElementById('sb-battery');
      batEl.textContent = bat.percent + '%';
      batEl.style.color = bat.low ? 'var(--danger)' : 'var(--ok)';
    } else {
      batItem.style.display = 'none';
    }
  }
  var steadyItem = document.getElementById('sb-steady-item');
  if (steadyItem && ('steady_active' in d || 'hw' in d)) {
    var steadyOn = !!d.steady_active;
    steadyItem.style.display = hw.mpu6050 ? '' : 'none';
    var stEl = document.getElementById('sb-steady');
    stEl.textContent = steadyOn ? t('on') : t('off');
    stEl.style.color = steadyOn ? 'var(--ok)' : 'var(--muted)';
    var stBtn = document.getElementById('steady-toggle');
    if (stBtn) stBtn.classList.toggle('active', steadyOn);
  }
  var ds4 = d.ds4;
  if (ds4) {
    document.getElementById('sb-ds4').textContent = ds4.connected ? t('on') : '--';
    var ds4Dot = document.getElementById('ds4-status-dot');
    var ds4Text = document.getElementById('ds4-status-text');
    if (ds4Dot) ds4Dot.style.background = ds4.connected ? 'var(--ok)' : 'var(--danger)';
    if (ds4Text) {
      ds4Text.textContent = ds4.connected
        ? t('ds4_connected_fmt', {n: ds4.connect_count})
        : t('ds4_not_connected');
      ds4Text.style.color = ds4.connected ? 'var(--ok)' : 'var(--muted)';
    }
    var btDiscBtn = document.getElementById('bt-disconnect-btn');
    if (btDiscBtn) btDiscBtn.style.display = ds4.connected ? '' : 'none';
    if (ds4.crane_arm_closed !== undefined) {
      craneArmClosed = ds4.crane_arm_closed;
      updateCraneArmUI();
    }
    if (ds4.crane_grip !== undefined) {
      craneGripPosition = ds4.crane_grip;
      updateCraneGripUI();
    }
  }
  if (d.crane_arm_closed !== undefined) {
    craneArmClosed = d.crane_arm_closed;
    updateCraneArmUI();
  }
  if (d.crane_grip_position !== undefined) {
    craneGripPosition = d.crane_grip_position;
    updateCraneGripUI();
  }
  if (d.cv_mode !== undefined) {
    currentCvMode = d.cv_mode;
    syncCvUI();   // v1.6.17: карточка, бейдж и кнопка «YOLO» — из одного места
  }
  if (d.headlight !== undefined) {
    hlMainOn = d.headlight;
    setHeadlightUI(hlMainOn);
  }
  if (d.side_lights !== undefined) {
    hlSideOn = d.side_lights;
    setSideLightsUI(hlSideOn);
  }
  if (d.left_blinker !== undefined) {
    hlLeftSignal = d.left_blinker;
    document.getElementById('hl-left-signal').className = 'signal-btn ' + (hlLeftSignal ? 'on' : 'off');
    refreshBlinkerText('left');
    var lDot = document.getElementById('blinker-left-dot');
    if (lDot) lDot.dataset.on = hlLeftSignal ? '1' : '0';
  }
  if (d.right_blinker !== undefined) {
    hlRightSignal = d.right_blinker;
    document.getElementById('hl-right-signal').className = 'signal-btn ' + (hlRightSignal ? 'on' : 'off');
    refreshBlinkerText('right');
    var rDot = document.getElementById('blinker-right-dot');
    if (rDot) rDot.dataset.on = hlRightSignal ? '1' : '0';
  }
  if (d.voice) {
    var v = d.voice;
    var vDot = document.getElementById('voice-status-dot');
    var vText = document.getElementById('voice-status-text');
    var vStart = document.getElementById('voice-start-btn');
    var vStop = document.getElementById('voice-stop-btn');
    if (vDot) vDot.style.background = v.active ? 'var(--ok)' : (v.available ? 'var(--warn)' : 'var(--muted)');
    if (vText) {
      vText.textContent = v.active ? t('voice_listening') : (v.available ? t('voice_ready') : t('voice_inactive'));
      vText.style.color = v.active ? 'var(--ok)' : 'var(--muted)';
    }
    if (vStart && vStop) {
      if (v.active) { vStart.style.display = 'none'; vStop.style.display = ''; }
      else { vStart.style.display = ''; vStop.style.display = 'none'; }
    }
    if (v.last_command) document.getElementById('voice-last-cmd').textContent = v.last_command;
  }
  if (d.led_mode !== undefined) {
    currentLedMode = d.led_mode;
    syncLedUI();  // v1.6.17: карточка и быстрая кнопка «Радуга» — из одного места
  }
}

function setIrVal(id, val) {
  var el = document.getElementById(id);
  if (!el) return;
  if (val === null || val === undefined) {
    el.textContent = t('ir_na');
    el.style.color = 'var(--muted)';
  } else if (val) {
    el.textContent = t('ir_line');
    el.style.color = 'var(--danger)';
  } else {
    el.textContent = t('ir_clear');
    el.style.color = 'var(--ok)';
  }
}

function refreshBlinkerText(side) {
  var statEl = document.getElementById('blinker-' + side + '-status');
  if (!statEl) return;
  var on = side === 'left' ? hlLeftSignal : hlRightSignal;
  statEl.textContent = on ? t('on') : t('off');
  statEl.style.color = on ? 'var(--warn)' : 'var(--muted)';
}

// Фары/габариты: состояния синхронизируются и в карточке, и в мини-статус-баре
// полноэкранного режима
function setHeadlightUI(on) {
  var btn = document.getElementById('hl-main');
  if (btn) btn.className = 'headlight-btn ' + (on ? 'on' : 'off');
  var q = document.getElementById('fs-hl-main');
  if (q) q.className = 'quick-btn ' + (on ? 'on' : 'off');
}
function setSideLightsUI(on) {
  var btn = document.getElementById('hl-side');
  if (btn) btn.className = 'headlight-btn ' + (on ? 'on' : 'off');
  var q = document.getElementById('fs-hl-side');
  if (q) q.className = 'quick-btn ' + (on ? 'on' : 'off');
}

function toggleHeadlight() {
  hlMainOn = !hlMainOn;
  sendCommand('headlight', { action: hlMainOn ? 'on' : 'off' });
  setHeadlightUI(hlMainOn);
}
function toggleSideLights() {
  hlSideOn = !hlSideOn;
  sendCommand('side_lights', { action: hlSideOn ? 'on' : 'off' });
  setSideLightsUI(hlSideOn);
}

function updateCraneArmUI() {
  var toggleBtn = document.getElementById('crane-arm-toggle');
  if (toggleBtn) {
    if (craneArmClosed) {
      toggleBtn.classList.add('active');
      toggleBtn.textContent = t('crane_release');
    } else {
      toggleBtn.classList.remove('active');
      toggleBtn.textContent = t('crane_grab_release');
    }
  }
  // синхронная кнопка в мини-статус-баре полноэкранного режима
  var q = document.getElementById('fs-crane-arm');
  if (q) q.className = 'quick-btn ' + (craneArmClosed ? 'on' : 'off');
}

function toggleCraneArm() {
  craneArmClosed = !craneArmClosed;
  sendCommand('crane', { action: craneArmClosed ? 'arm_close' : 'arm_open' });
  updateCraneArmUI();
}

function updateCraneGripUI() {
  var lowBtn = document.getElementById('crane-grip-low');
  var midBtn = document.getElementById('crane-grip-mid');
  var highBtn = document.getElementById('crane-grip-high');
  var label = document.getElementById('crane-grip-label');
  if (!lowBtn) return;
  lowBtn.classList.remove('active');
  midBtn.classList.remove('active');
  highBtn.classList.remove('active');
  // v1.6.16: high вернулся — верх рабочего хода 100..150 (было 170 вне
  // диапазона и 180° до v1.6.4 — упор в механический стоп)
  var angleMap = { low: 100, mid: 135, high: 150 };
  var keyMap = { low: 'grip_low', mid: 'grip_mid', high: 'grip_high' };
  if (craneGripPosition === 'low') lowBtn.classList.add('active');
  else if (craneGripPosition === 'mid') midBtn.classList.add('active');
   else if (craneGripPosition === 'high') highBtn.classList.add('active');
  if (label && keyMap[craneGripPosition] !== undefined) {
    label.textContent = t('grip_label_fmt',
      {s: t(keyMap[craneGripPosition]), a: angleMap[craneGripPosition]});
  }
}

// ===================== Servo Control (степперы ±1°) =====================
// Степперы: точная настройка по 1 градусу с удержанием (автоповтор)
// и прямым вводом угла. Лимиты — только из config.py (SERVO_LIMITS),
// редактирование из UI удалено v1.3.0. Каналы 3 и 4 убраны (v1.6.8).

function servoDefById(id) {
  for (var i = 0; i < servoDefs.length; i++) {
    if (servoDefs[i].id === id) return servoDefs[i];
  }
  return null;
}

function clampAngle(def, angle) {
  angle = parseInt(angle, 10);
  if (isNaN(angle)) angle = def.init;
  return Math.max(def.min, Math.min(def.max, angle));
}

function sendServoAngle(id, angle) {
  var def = servoDefById(id);
  if (!def) return;
  var clamped = clampAngle(def, angle);
  def.cur = clamped;
  var inp = document.querySelector('input.servo-angle-input[data-servo="' + id + '"]');
  var val = document.querySelector('label .val[data-servo-val="' + id + '"]');
  if (inp) inp.value = clamped;
  if (val) val.textContent = clamped + '\u00B0';
  sendCommand('servo', { id: id, angle: clamped });
}

function buildServoGrid() {
  var grid = document.getElementById('servo-grid');
  if (!grid) return;
  var hadFocus = document.activeElement && document.activeElement.matches &&
                 document.activeElement.matches('input.servo-angle-input');
  if (hadFocus) return;   // не пересобираем, пока пользователь вводит угол
  grid.innerHTML = '';
  servoDefs.forEach(function(s) {
    if (s.cur === undefined) s.cur = s.init;
    var item = document.createElement('div');
    item.className = 'servo-item';
    item.innerHTML = '<label>' + t(s.nameKey) + ' <span class="val" data-servo-val="' + s.id + '">' + s.cur + '\u00B0</span></label>' +
      '<div class="servo-step-row">' +
      '<button type="button" class="servo-step-btn" data-servo-dec="' + s.id + '" title="' + t('servo_step_minus') + '">&minus;</button>' +
      '<input type="number" class="servo-angle-input" data-servo="' + s.id + '" min="' + s.min + '" max="' + s.max + '" value="' + s.cur + '">' +
      '<button type="button" class="servo-step-btn" data-servo-inc="' + s.id + '" title="' + t('servo_step_plus') + '">+</button>' +
      '</div>' +
      '<div class="servo-limits-row"><span class="servo-limit-label">' + s.min + '\u2013' + s.max + '\u00B0</span></div>';
    grid.appendChild(item);
  });

  // --- степперы: тап = ±1°, удержание = автоповтор ----------------------
  document.querySelectorAll('.servo-step-btn').forEach(function(btn) {
    var repeatTimer = null, delayTimer = null;
    function stepOnce() {
      var isInc = btn.hasAttribute('data-servo-inc');
      var id = parseInt(isInc ? btn.getAttribute('data-servo-inc')
                              : btn.getAttribute('data-servo-dec'), 10);
      var def = servoDefById(id);
      if (!def) return;
      sendServoAngle(id, def.cur + (isInc ? 1 : -1));
    }
    function stopRepeat() {
      if (delayTimer) { clearTimeout(delayTimer); delayTimer = null; }
      if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = null; }
    }
    btn.addEventListener('pointerdown', function(e) {
      e.preventDefault();
      stepOnce();
      delayTimer = setTimeout(function() {
        repeatTimer = setInterval(stepOnce, 120);   // ~8°/с при удержании
      }, 400);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function(ev) {
      btn.addEventListener(ev, stopRepeat);
    });
    btn.addEventListener('contextmenu', function(e) { e.preventDefault(); });
  });

  // --- прямой ввод угла ---------------------------------------------------
  document.querySelectorAll('input.servo-angle-input').forEach(function(inp) {
    inp.addEventListener('change', function() {
      sendServoAngle(parseInt(inp.getAttribute('data-servo'), 10), inp.value);
    });
  });
}

function applyServoLimits(limits) {
  for (var sid in limits) {
    var lim = limits[sid];
    var id = parseInt(sid, 10);
    var def = servoDefById(id);
    if (!def) continue;
    def.min = lim.min;
    def.max = lim.max;
    if (def.cur === undefined) def.cur = def.init;
    def.cur = clampAngle(def, def.cur);
    var angleInp = document.querySelector('input.servo-angle-input[data-servo="' + sid + '"]');
    if (angleInp) {
      angleInp.min = lim.min;
      angleInp.max = lim.max;
      // не затираем значение, пока пользователь редактирует поле
      if (document.activeElement !== angleInp) angleInp.value = def.cur;
    }
    var val = document.querySelector('label .val[data-servo-val="' + sid + '"]');
    if (val) val.textContent = def.cur + '\u00B0';
  }
}

var joystickContainer = document.getElementById('joystick-container');
var joystickKnob = document.getElementById('joystick-knob');
var joystickLabel = document.getElementById('joystick-label');

// Подпись направления движения по логическому dir (dir_forward и т.д.)
function dirLabel(dir) {
  var s = t('dir_' + dir);
  return s === ('dir_' + dir) ? dir : s;
}
function setWheelLabels(txt) {
  if (joystickLabel) joystickLabel.textContent = txt;
  var fjl = document.getElementById('fs-joystick-label');
  if (fjl) fjl.textContent = txt;
}
function setCamLabels(txt) {
  if (camJoystickLabel) camJoystickLabel.textContent = txt;
  var fcl = document.getElementById('fs-cam-joystick-label');
  if (fcl) fcl.textContent = txt;
}

// Универсальный джойстик на Pointer Events: у каждого свой pointerId, поэтому
// «колёса» и «камера» работают одновременно двумя пальцами. Раньше оба
// слушали общие touchend/touchmove и брали touches[0]: отпускание одного
// пальца сбрасывало второй джойстик, а камера «читала» палец колёс.
function makeStick(container, knob, pad, onMove, onEnd) {
  if (!container || !knob) return null;
  // v1.6.15: джойстик ФИКСИРОВАННЫЙ — ручка больше не прыгает к точке
  // касания. Вектор команды = смещение пальца от места ПЕРВОГО касания
  // (origin), ограниченное радиусом основания; само касание без движения
  // даёт нулевую команду (робот не дёргается при простом тапе).
  var activeId = null, rect = null, origin = null, rotated = false;
  function radius() {
    if (!rect) {          // rect кэшируется на время драга (без reflow на каждый move)
      var b = container.getBoundingClientRect();
      rect = { x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width / 2 - pad };
    }
    return rect;
  }
  function handle(e) {
    var c = radius();
    // v1.6.17: в повёрнутой раскладке смещение пересчитывается из экранных
    // осей в оси джойстика (rotateStick; rotated выяснен при pointerdown)
    var v = PanelCore.rotateStick(e.clientX - origin.x, e.clientY - origin.y, rotated);
    var dx = v[0], dy = v[1];
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > c.r) { dx = dx / dist * c.r; dy = dy / dist * c.r; }
    knob.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
    onMove(dx, dy, c.r);
  }
  function finish() {
    if (activeId === null) return;
    activeId = null;
    knob.classList.add('spring-back');
    knob.style.transform = 'translate(-50%, -50%)';
    setTimeout(function() { knob.classList.remove('spring-back'); }, 300);
    onEnd();
  }
  container.addEventListener('pointerdown', function(e) {
    if (activeId !== null) return;
    activeId = e.pointerId;
    rect = null;
    rotated = stickRotated(container);
    origin = { x: e.clientX, y: e.clientY };
    try { container.setPointerCapture(e.pointerId); } catch (err) {}
    knob.classList.remove('spring-back');
    e.preventDefault();
    onMove(0, 0, radius().r);   // касание без движения = ноль команды
  });
  container.addEventListener('pointermove', function(e) {
    if (e.pointerId === activeId) handle(e);
  });
  function up(e) { if (e.pointerId === activeId) finish(); }
  container.addEventListener('pointerup', up);
  container.addEventListener('pointercancel', up);
  container.addEventListener('lostpointercapture', up);
  return { release: finish, active: function() { return activeId !== null; } };
}

function sendMoveDir(dir, force) {
  var now = Date.now();
  if (dir !== lastSentDir || (force && now - moveThrottle > 150)) {
    sendCommand('move', { dir: dir });
    lastSentDir = dir;
    moveThrottle = now;
  }
}

function onWheelsMove(dx, dy) {
  var dir = PanelCore.vectorToDir(dx, dy, 10);
  setWheelLabels(dirLabel(dir) || dir);
  sendMoveDir(dir, true);          // тот же темп повторов, что и раньше (150 мс)
}
function onWheelsEnd() {
  setWheelLabels(t('joy_wheels_default'));
  sendMoveDir('stop', false);
}

var wheelsStick = makeStick(joystickContainer, joystickKnob, 24, onWheelsMove, onWheelsEnd);

var camJoystickContainer = document.getElementById('cam-joystick-container');
var camJoystickKnob = document.getElementById('cam-joystick-knob');
var camJoystickLabel = document.getElementById('cam-joystick-label');
// v1.6.10: текущие углы камеры берутся из servoDefs (def.cur синхронизируется с
// сервером), а не из отдельных переменных — иначе шаги начинались с устаревших
// значений, а лимиты ловились лишь у стрелок.
function camCur(id) {
  var def = servoDefById(id);
  return def && def.cur !== undefined ? def.cur : 90;
}
function camClamp(id, v) {
  var def = servoDefById(id);
  var lo = def ? def.min : 0, hi = def ? def.max : 180;
  return PanelCore.clampAngle(v, lo, hi);
}

var camLastSent = { pan: 0, tilt: 0 };

function setCamera(newPan, newTilt) {
  // троттлинг: touchmove на телефоне стреляет до 120 раз/с — спам
  // командами серво давал дрожание камеры и нагрев (не чаще 25 Гц)
  var now = Date.now();
  if (newPan !== camCur(1) && now - camLastSent.pan > 40) {
    sendServoAngle(1, newPan);
    camLastSent.pan = now;
  }
  if (newTilt !== camCur(2) && now - camLastSent.tilt > 40) {
    sendServoAngle(2, newTilt);
    camLastSent.tilt = now;
  }
}

// Джойстик камеры — ШАГОВЫЙ: пока рычаг отклонён, камера двигается на 5° за тик
// (CAM_STEP_MS), в сторону отклонения, строго в пределах лимитов серво.
var CAM_STEP_DEG = 5;
var CAM_STEP_MS = 150;
var CAM_STICK_DEADZONE = 0.35;
var camStickVec = { x: 0, y: 0 };
var camStepTimer = null;

function camStepOnce() {
  var d = PanelCore.stickToCamStep(camStickVec.x, camStickVec.y, CAM_STICK_DEADZONE, CAM_STEP_DEG);
  if (!d[0] && !d[1]) return;
  var pan = camClamp(1, camCur(1) + d[0]);
  var tilt = camClamp(2, camCur(2) + d[1]);
  setCamera(pan, tilt);
  setCamLabels(t('joy_cam_pos_fmt', {p: pan, t: tilt}));
}
function camStepStop() {
  if (camStepTimer) { clearInterval(camStepTimer); camStepTimer = null; }
  camStickVec = { x: 0, y: 0 };
}

function onCamMove(dx, dy, r) {
  camStickVec = r ? { x: dx / r, y: dy / r } : { x: 0, y: 0 };
  var active = Math.abs(camStickVec.x) > CAM_STICK_DEADZONE || Math.abs(camStickVec.y) > CAM_STICK_DEADZONE;
  if (!active) {
    if (camStepTimer) { clearInterval(camStepTimer); camStepTimer = null; }
    setCamLabels(t('joy_cam_default'));
    return;
  }
  if (!camStepTimer) {            // первый шаг — сразу, дальше по таймеру
    camStepOnce();
    camStepTimer = setInterval(camStepOnce, CAM_STEP_MS);
  }
}
function onCamEnd() {
  camStepStop();
  setCamLabels(t('joy_cam_default'));
}

var camStick = makeStick(camJoystickContainer, camJoystickKnob, 21, onCamMove, onCamEnd);

// ---- полноэкранный режим камеры (v1.6.8) --------------------------------
// Видео разворачивается на весь экран, слева джойстик движения,
// справа джойстик камеры, снизу мини статус-бар быстрых кнопок
// (фары / габариты / гудок / клешня). Видео-элемент переносится в оверлей,
// поэтому MJPEG-поток не открывается второй раз.
var driveOverlay = document.getElementById('drive-overlay');
var driveStage = document.getElementById('drive-stage');
var cameraWrap = document.querySelector('#card-camera .camera-wrap');
var CAMERA_BODY = 'camera-body';

// ---- v1.6.17: captive portal («Регистрация в сети») --------------------------
// Системное окно, которое Android/iOS открывают при подключении к Wi-Fi
// робота, оставляет страницу портретной: в нём нет ни fullscreen, ни
// блокировки ориентации, а свайп вниз от верха страницы считается жестом
// «обновить» и ПЕРЕЗАГРУЖАЕТ её (поэтому при движении ползунка страница
// обновлялась). Здесь три меры:
//   • «запас прокрутки»: в режиме управления страница держится прокрученной
//     на DRIVE_SCROLL_Y вниз (поле #scroll-guard) — SwipeRefreshLayout окна
//     игнорирует свайпы, пока страница может прокрутиться вверх;
//   • раскладка повёрнута на 90° (style.css, телефон держат верхом влево),
//     координаты джойстиков пересчитывает stickRotated;
//   • плашка «Открыть в браузер»: в настоящем браузере первый же тап даёт
//     fullscreen и горизонталь (armFsOnFirstTap ниже). Кнопка ведёт по
//     intent://-ссылке: окно портала Android 11+ показывает системную
//     страницу со ссылкой «Игнорировать и открыть браузер», по ней окно
//     закрывается и адрес панели открывается в браузере. В iOS и Android 10
//     это не работает — там запасной путь вручную (адрес + «Копировать»).
// Метка ?portal=1 в адресе — от redirect-сервера порта 80 (network.py).
var PORTAL = PanelCore.hasPortalMark(location.search);
var PORTAL_KIND = 'browser';
if (PORTAL) {
  // iPad: Safari и мини-браузер Apple неотличимы по UA; в настоящем браузере
  // есть Fullscreen API — значит, переходить никуда не нужно
  var portalFsOk = false;
  try { portalFsOk = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled); } catch (e) {}
  var portalUaKind = PanelCore.portalKind(navigator.userAgent, isCoarsePointer());
  if (!(portalUaKind === 'ios' && portalFsOk)) PORTAL_KIND = portalUaKind;
}
if (PORTAL && PORTAL_KIND === 'browser') {
  // в настоящем браузере метка не нужна (адрес виден в строке): убираем,
  // чтобы закладка или обновление страницы не зависели от неё
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
}
var DRIVE_SCROLL_Y = 600;
var PORTAL_STUCK_MS = 1500;
var portalBanner = document.getElementById('portal-banner');
var portalHint = document.getElementById('portal-hint');
var portalManual = document.getElementById('portal-manual');
var portalAddr = document.getElementById('portal-addr');
var portalOpenLink = document.getElementById('portal-open');
var portalCopyBtn = document.getElementById('portal-copy');
var portalCloseBtn = document.getElementById('portal-close');
var portalStuckTimer = null;
var portalHidden = false;

function isCoarsePointer() {
  try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; }
}
// В окне портала из режима вышли вручную — до закрытия этого окна не навязываем
function portalSessionOff() {
  try { return sessionStorage.getItem('picarpro_portal_drive') === '0'; } catch (e) { return false; }
}
function driveForcedByPortal() {
  return PORTAL && !portalSessionOff();
}
// Входить ли в режим управления при открытии страницы: тач-устройство и либо
// окно портала (даже если раньше выходили вручную — без режима управления
// здесь не обойтись), либо пользователь не отказывался от авто-режима
// (localStorage autoDrive ставит exitDriveMode).
function driveWanted() {
  if (!isCoarsePointer()) return false;
  if (driveForcedByPortal()) return true;
  var want = '1';
  try { want = localStorage.getItem('autoDrive'); } catch (e) {}
  return want !== '0';                         // сам вышел — не навязываем
}
function driveActive() {
  return document.documentElement.classList.contains('drive-boot') ||
    document.body.classList.contains('drive-mode');
}

// «Запас прокрутки»: пока режим включён, страница держится прокрученной вниз;
// окно портала не начинает «обновление», если страница может прокрутиться
// вверх. Скроллить пальцем не даёт touch-action:none у #drive-overlay,
// поэтому запас меняется только здесь. Нужен только тач-устройствам — жест
// «обновить» бывает только у них.
function syncScrollGuard() {
  if (!isCoarsePointer() || !driveActive()) return;
  var y = 0;
  try { y = window.pageYOffset || 0; } catch (e) {}
  if (y < DRIVE_SCROLL_Y) {
    try { window.scrollTo(0, DRIVE_SCROLL_Y); } catch (e) {}
  }
}
window.addEventListener('scroll', syncScrollGuard, {passive: true});
window.addEventListener('resize', onDriveLayout);
window.addEventListener('orientationchange', onDriveLayout);
function onDriveLayout() {
  syncScrollGuard();
  syncPortalReserve();
  // при смене ориентации новые размеры применяются позже — сверяем ещё раз
  setTimeout(function () { syncScrollGuard(); syncPortalReserve(); }, 250);
}

// Раскладка управления повёрнута на 90° (окно портала в портрете) — у
// оверлея есть CSS-transform. В настоящем landscape его нет.
function layoutRotated() {
  if (!driveOverlay) return false;
  var tr = '';
  try { tr = getComputedStyle(driveOverlay).transform; } catch (e) {}
  return !!tr && tr !== 'none';
}
function stickRotated(container) {
  if (!driveOverlay || !driveOverlay.contains(container)) return false;   // джойстики панели не повёрнуты
  return layoutRotated();
}

function portalUrl() {
  return location.protocol + '//' + location.host + '/';
}
// Плашку показываем только в системном окне портала и пока включён режим
function portalBannerWanted() {
  return !!(PORTAL && PORTAL_KIND !== 'browser' && !portalHidden && driveActive());
}
function updatePortalTexts() {
  var ios = PORTAL_KIND === 'ios';
  if (portalHint) portalHint.textContent = t('portal_android_hint');
  if (portalManual) portalManual.textContent = t(ios ? 'portal_ios_manual' : 'portal_android_manual');
  if (portalAddr) portalAddr.value = portalUrl();
}
function syncPortalBanner() {
  if (!portalBanner) return;
  var show = portalBannerWanted();
  portalBanner.classList.toggle('visible', show);
  portalBanner.classList.toggle('ios', PORTAL_KIND === 'ios');
  if (!show) {
    if (portalStuckTimer) { clearTimeout(portalStuckTimer); portalStuckTimer = null; }
    portalBanner.classList.remove('stuck');
  } else {
    // уже пробовали перейти — показываем путь вручную сразу
    var tried = false;
    try { tried = sessionStorage.getItem('picarpro_portal_tried') === '1'; } catch (e) {}
    portalBanner.classList.toggle('stuck', tried);
  }
  if (portalOpenLink) {
    // intent://-ссылка: в браузере откроется тот же адрес панели, что и в окне портала
    portalOpenLink.href = PanelCore.openInBrowserUrl(location.host + '/',
      PanelCore.withPortalMark(portalUrl()));
  }
  // класс на <html> ставит boot.js (запас места до app.js); держим, пока плашка видна
  document.documentElement.classList.toggle('portal-ui', show);
  syncPortalReserve();
}
// В повёрнутой раскладке над управлением оставлено место ровно под плашку
function syncPortalReserve() {
  var px = 0;
  if (portalBanner && portalBanner.classList.contains('visible') && layoutRotated()) {
    px = Math.ceil(portalBanner.getBoundingClientRect().bottom + 4);
  }
  document.documentElement.style.setProperty('--portal-reserve', (px > 0 ? px : 0) + 'px');
}

if (portalOpenLink) portalOpenLink.addEventListener('click', function() {
  if (portalStuckTimer) clearTimeout(portalStuckTimer);
  portalBanner.classList.remove('stuck');
  try { sessionStorage.setItem('picarpro_portal_tried', '1'); } catch (e) {}
  // страница никуда не ушла (Android 10, WebView без обработки intent://)
  // или в неё вернулись назад из страницы ошибки — показываем путь вручную
  portalStuckTimer = setTimeout(function() {
    portalStuckTimer = null;
    portalBanner.classList.add('stuck');
    syncPortalReserve();
  }, PORTAL_STUCK_MS);
});
if (portalCloseBtn) portalCloseBtn.addEventListener('click', function() {
  portalHidden = true;          // до следующей загрузки страницы
  syncPortalBanner();
});
if (portalCopyBtn) portalCopyBtn.addEventListener('click', copyPortalAddr);
function copyPortalAddr() {
  var addr = portalUrl();
  function report(ok) {
    toast(ok ? t('portal_copied_fmt', {s: addr}) : t('portal_copy_select'), ok ? 'success' : 'info');
  }
  // navigator.clipboard есть только на https; на http панели — выделение адреса
  // в поле + execCommand('copy'); не вышло — адрес уже выделен, копируем
  // через системное меню выделения
  function legacy() {
    var ok = false;
    try {
      if (portalAddr) {
        portalAddr.value = addr;
        portalAddr.select();
        if (portalAddr.setSelectionRange) portalAddr.setSelectionRange(0, addr.length);
      }
      ok = document.execCommand('copy');
    } catch (e) {}
    report(ok);
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(addr).then(function() { report(true); }, legacy);
      return;
    }
  } catch (e) {}
  legacy();
}

function enterDriveMode() {
  if (!cameraWrap || !driveStage) return;
  driveStage.insertBefore(cameraWrap, driveStage.firstChild);
  document.body.classList.add('drive-mode');
  // v1.6.17: ранний класс boot.js (оверлей до первого кадра) больше не нужен
  document.documentElement.classList.remove('drive-boot');
  // пытаемся занять настоящий fullscreen (спрятать адресную строку браузера);
  // на iOS Safari Fullscreen API нет — оверлей и так закрывает весь экран
  var el = document.documentElement;
  try {
    var p = null;
    if (el.requestFullscreen) p = el.requestFullscreen();
    else if (el.webkitRequestFullscreen) p = el.webkitRequestFullscreen();
    if (p && p.catch) p.catch(function() {});
  } catch (e) {}
  // v1.6.14: полноэкранный режим управления — в ГОРИзонтальной ориентации
  lockLandscape();
  // запись «хочу авто-режим» не трогаем, если режим навязан окном портала:
  // отказ пользователя (autoDrive=0) должен пережить подключение к Wi-Fi
  if (!driveForcedByPortal()) {
    try { localStorage.setItem('autoDrive', '1'); } catch (e) {}
  }
  updateVideoFeed();
  // v1.6.17: «запас прокрутки» от обновления страницы и плашка окна портала
  syncScrollGuard();
  syncPortalBanner();
}
// v1.6.14: блокировка горизонтальной ориентации (лучшее усилие).
// Работает в Chrome/Android ТОЛЬКО в настоящем fullscreen — поэтому
// вызывается после requestFullscreen; на iOS API нет — показывается
// CSS-подсказка «поверните телефон» (см. #drive-rotate-hint в style.css).
function lockLandscape() {
  try {
    if (window.screen && screen.orientation && screen.orientation.lock) {
      var r = screen.orientation.lock('landscape');
      if (r && r.catch) r.catch(function() {});
    }
  } catch (e) {}
}
function exitDriveMode() {
  var body = document.getElementById(CAMERA_BODY);
  if (cameraWrap && body) body.insertBefore(cameraWrap, body.firstChild);
  document.body.classList.remove('drive-mode');
  try {
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
    else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
  } catch (e) {}
  try { screen.orientation.unlock(); } catch (e) {}
  // выход вручную = пользователь не хочет авто-полный экран при следующем
  // открытии страницы (в т.ч. после авто-редиректа captive portal)
  try { localStorage.setItem('autoDrive', '0'); } catch (e) {}
  // v1.6.17: страница окна портала открывается с меткой ?portal=1, которая
  // вернула бы режим при следующей загрузке — выход запоминаем на сессию окна
  // (это же значение читают boot.js и driveWanted)
  try { sessionStorage.setItem('picarpro_portal_drive', '0'); } catch (e) {}
  document.documentElement.classList.remove('drive-boot');
  onWheelsEnd();
  onCamEnd();
  updateVideoFeed();
  syncPortalBanner();
  // «запас прокрутки» больше не нужен — возвращаем страницу к началу
  if (isCoarsePointer()) {
    try { window.scrollTo(0, 0); } catch (e) {}
  }
}

var fsEnterBtn = document.getElementById('fs-enter-btn');
if (fsEnterBtn) {
  fsEnterBtn.addEventListener('click', function(e) {
    // кнопка живёт внутри collapsible-заголовка карточки — без
    // stopPropagation клик ещё и сворачивал бы карточку камеры
    e.stopPropagation();
    enterDriveMode();
  });
}
var driveExitBtn = document.getElementById('drive-exit');
if (driveExitBtn) driveExitBtn.addEventListener('click', exitDriveMode);

// v1.6.14: авто-вход в полноэкранный режим управления при открытии страницы
// с телефона/планшета — в том числе по авто-редиректу captive portal
// (подключился к Wi-Fi робота -> открылось управление сразу во весь экран).
// Настоящий fullscreen браузеры разрешают только по жесту пользователя:
// оверлей управления открывается сразу (на весь вьюпорт, с подсказкой
// повернуть телефон), а ПЕРВЫЙ ТАП в любой джойстик/кнопку доводит до
// настоящего fullscreen с блокировкой горизонтальной ориентации —
// см. armFsOnFirstTap ниже.
// v1.6.17: условие входа — driveWanted (окно портала открывает режим всегда,
// даже если раньше из него выходили).
(function () {
  if (!driveOverlay) return;
  if (driveWanted() && !document.body.classList.contains('drive-mode')) enterDriveMode();
  // boot.js показал оверлей заранее, а app.js в режим не вошёл (сами выходили
  // или это окно без тача) — снимаем сразу, не дожидаясь тайм-аута boot.js
  if (!document.body.classList.contains('drive-mode')) {
    document.documentElement.classList.remove('drive-boot');
  }
  syncPortalBanner();
})();
// первый жест в оверлее: полный экран + горизонталь (если ещё не в нём)
(function () {
  var stage = document.getElementById('drive-overlay');
  if (!stage) return;
  function armFs() {
    var inFs = document.fullscreenElement || document.webkitFullscreenElement;
    if (!inFs) {
      var el = document.documentElement;
      try {
        var p = null;
        if (el.requestFullscreen) p = el.requestFullscreen();
        else if (el.webkitRequestFullscreen) p = el.webkitRequestFullscreen();
        if (p && p.catch) p.catch(function() { lockLandscape(); });
        else lockLandscape();
      } catch (e) { lockLandscape(); }
    } else {
      lockLandscape();
    }
    stage.removeEventListener('pointerdown', armFs);
    stage.removeEventListener('touchstart', armFs);
  }
  stage.addEventListener('pointerdown', armFs, {passive: true});
  stage.addEventListener('touchstart', armFs, {passive: true});
})();

// Джойстики полноэкранного режима — те же обработчики, другие контейнеры
var fsWheelsStick = makeStick(
  document.getElementById('fs-joystick-container'),
  document.getElementById('fs-joystick-knob'), 24, onWheelsMove, onWheelsEnd);
var fsCamStick = makeStick(
  document.getElementById('fs-cam-joystick-container'),
  document.getElementById('fs-cam-joystick-knob'), 21, onCamMove, onCamEnd);

// ---- клавиатура: W/A/S/D — колёса (A/D сами по себе только руль),
// Q/E — разворот на месте, Пробел — стоп, Esc — аварийный стоп,
// стрелки и I/J/K/L — камера (v1.6.0: стрелки отданы камере) ----
// Камера: стрелки и I/J/K/L, шаг 5° за нажатие. Таблица дельт — в
// panel-core.js (PanelCore.camKeyDelta), проверяется node-тестами:
// вверх = tilt +5, вниз = tilt -5, вправо = pan -5, влево = pan +5
// (v1.6.1: убрана инверсия tilt у стрелок и I/K).
var heldKeys = {};
function typingTarget(e) {
  var tag = e.target && e.target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}
function applyKeyDir() {
  var dir = PanelCore.combineKeys(heldKeys);
  if (!(wheelsStick && wheelsStick.active()) && !(fsWheelsStick && fsWheelsStick.active())) {
    setWheelLabels(dir === 'stop' ? t('joy_wheels_default') : (dirLabel(dir) || dir));
  }
  sendMoveDir(dir, false);
}
document.addEventListener('keydown', function(e) {
  if (typingTarget(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') {
    // Esc: выход из полноэкранного режима + аварийный стоп (всегда)
    if (document.body.classList.contains('drive-mode')) exitDriveMode();
    emergencyStop();
    e.preventDefault();
    return;
  }
  if (e.key === ' ') {
    heldKeys = {};
    sendMoveDir('stop', false);
    e.preventDefault();
    return;
  }
  var ck = PanelCore.camKeyDelta(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  if (ck) {
    setCamera(camClamp(1, camCur(1) + ck[0]), camClamp(2, camCur(2) + ck[1]));
    e.preventDefault();
    return;
  }
  var act = PanelCore.keyAction(e.key);
  if (!act) return;
  e.preventDefault();               // стрелки не должны скроллить страницу
  if (e.repeat) return;
  heldKeys[act] = true;
  applyKeyDir();
});
document.addEventListener('keyup', function(e) {
  if (typingTarget(e)) return;
  var act = PanelCore.keyAction(e.key);
  if (!act) return;
  delete heldKeys[act];
  applyKeyDir();                    // отпустили одну из двух — едем по оставшейся
});

// Безопасность: потеряли фокус / вкладку скрыли / пальцы ушли — стоп.
// Иначе робот ехал бы дальше с «залипшей» клавишей или зажатым джойстиком.
function releaseAllInputs() {
  heldKeys = {};
  if (wheelsStick) wheelsStick.release();
  if (camStick) camStick.release();
  if (fsWheelsStick) fsWheelsStick.release();
  if (fsCamStick) fsCamStick.release();
  if (lastSentDir !== 'stop') sendMoveDir('stop', false);
}
window.addEventListener('blur', releaseAllInputs);
document.addEventListener('visibilitychange', function() {
  if (document.hidden) releaseAllInputs();
  reportView();
  flushPendingStatus();
  if (!document.hidden) reconnectNow();
});

function emergencyStop() {
  heldKeys = {};
  releaseAllInputs();
  lastSentDir = 'stop';
  sendCommand('estop', {});
  toast(t('toast_estop'), 'error');
}

// ---- Компьютерное зрение: режимы с оверлеем поверх камеры ---------------
// (Color, CV Line, Hand, WatchDog, YOLO Mask). trackLineCV/trackHand/findColor/
// watchDog стартуют как авто-режимы с камерой — сервер сам вешает оверлей.
//
// v1.6.17: единая точка смены CV-режима — карточка и кнопка «YOLO» в
// статус-баре полноэкранного режима. Текущий режим хранит currentCvMode:
// его же подтверждает сервер (cv_mode в статусе по WebSocket).
function setCvMode(mode) {
  currentCvMode = mode;
  syncCvUI();
  var handRow = document.getElementById('hand-color-row');
  if (handRow) handRow.style.display = (mode === 'findColor') ? '' : 'none';
  if (mode === 'findlineCV') { sendCommand('auto', { func: 'trackLineCV' }); return; }
  if (mode === 'trackHand') { sendCommand('auto', { func: 'trackHand' }); return; }   // v1.6.10: рука — YOLO-pose, HSV не нужен
  if (mode === 'findColor') { sendCommand('auto', { func: 'findColor' }); return; }
  if (mode === 'watchDog') { sendCommand('auto', { func: 'watchDog' }); return; }
  // 'none' и чистые CV-режимы (YOLO Mask): робот стоит, оверлей — отдельно
  sendCommand('auto', { func: 'stop' });
  sendCommand('cv_mode', { mode: mode });
}
function syncCvUI() {
  document.querySelectorAll('.cv-btn[data-cv]').forEach(function(b) {
    b.classList.toggle('active', b.dataset.cv === currentCvMode);
  });
  setQuickOn('fs-yolo', currentCvMode === 'yoloSeg');
  setCvBadge(currentCvMode);
}
document.querySelectorAll('.cv-btn[data-cv]').forEach(function(btn) {
  btn.addEventListener('click', function() { setCvMode(btn.dataset.cv); });
});

document.querySelectorAll('#hand-color-group .gbtn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    document.querySelectorAll('#hand-color-group .gbtn').forEach(function(b) { b.classList.remove('active'); });
    btn.classList.add('active');
    sendCommand('hand_color', { preset: btn.dataset.preset });
  });
});

function bindHandSlider(id, valId) {
  var el = document.getElementById(id);
  var valEl = document.getElementById(valId);
  if (!el || !valEl) return;
  el.addEventListener('input', function() { valEl.textContent = el.value; });
}
bindHandSlider('hand-h-low', 'hand-h-low-val');
bindHandSlider('hand-s-low', 'hand-s-low-val');
bindHandSlider('hand-v-low', 'hand-v-low-val');
bindHandSlider('hand-h-high', 'hand-h-high-val');
bindHandSlider('hand-s-high', 'hand-s-high-val');
bindHandSlider('hand-v-high', 'hand-v-high-val');

var handColorApply = document.getElementById('hand-color-apply');
if (handColorApply) {
  handColorApply.addEventListener('click', function() {
    sendCommand('hand_color', {
      h_low: parseInt(document.getElementById('hand-h-low').value),
      s_low: parseInt(document.getElementById('hand-s-low').value),
      v_low: parseInt(document.getElementById('hand-v-low').value),
      h_high: parseInt(document.getElementById('hand-h-high').value),
      s_high: parseInt(document.getElementById('hand-s-high').value),
      v_high: parseInt(document.getElementById('hand-v-high').value),
    });
    document.querySelectorAll('#hand-color-group .gbtn').forEach(function(b) { b.classList.remove('active'); });
    toast(t('toast_hand_color'), 'success');
  });
}

var speedSlider = document.getElementById('speed-slider');
var speedVal = document.getElementById('speed-val');
if (speedSlider) {
  speedSlider.addEventListener('input', function() { speedVal.textContent = speedSlider.value + '%'; });
  speedSlider.addEventListener('change', function() { sendCommand('speed', { value: parseInt(speedSlider.value) }); });
}

document.querySelectorAll('.crane-arm-btn').forEach(function(btn) {
  btn.addEventListener('click', toggleCraneArm);
});

document.querySelectorAll('.crane-grip-btn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    var action = btn.dataset.action;
    if (action === 'grip_low') craneGripPosition = 'low';
    else if (action === 'grip_mid') craneGripPosition = 'mid';
    else if (action === 'grip_high') craneGripPosition = 'high';
    sendCommand('crane', { action: action });
    updateCraneGripUI();
  });
});

document.getElementById('hl-main').addEventListener('click', toggleHeadlight);
// v1.6.4: боковые габариты (Side lights) — кнопка в окне фар + геймпад L1
document.getElementById('hl-side').addEventListener('click', toggleSideLights);

document.getElementById('hl-left-signal').addEventListener('click', function() {
  hlLeftSignal = !hlLeftSignal;
  if (hlLeftSignal) {
    hlRightSignal = false;
    document.getElementById('hl-right-signal').className = 'signal-btn off';
    var rDot = document.getElementById('blinker-right-dot');
    if (rDot) rDot.dataset.on = '0';
    refreshBlinkerText('right');
  }
  sendCommand('blinker', { side: 'left', active: hlLeftSignal });
  this.className = 'signal-btn ' + (hlLeftSignal ? 'on' : 'off');
  var lDot = document.getElementById('blinker-left-dot');
  if (lDot) lDot.dataset.on = hlLeftSignal ? '1' : '0';
  refreshBlinkerText('left');
});

document.getElementById('hl-right-signal').addEventListener('click', function() {
  hlRightSignal = !hlRightSignal;
  if (hlRightSignal) {
    hlLeftSignal = false;
    document.getElementById('hl-left-signal').className = 'signal-btn off';
    var lDot = document.getElementById('blinker-left-dot');
    if (lDot) lDot.dataset.on = '0';
    refreshBlinkerText('left');
  }
  sendCommand('blinker', { side: 'right', active: hlRightSignal });
  this.className = 'signal-btn ' + (hlRightSignal ? 'on' : 'off');
  var rDot = document.getElementById('blinker-right-dot');
  if (rDot) rDot.dataset.on = hlRightSignal ? '1' : '0';
  refreshBlinkerText('right');
});

var ledColorInput = document.getElementById('led-color');

document.querySelectorAll('.color-preset').forEach(function(btn) {
  btn.addEventListener('click', function() {
    ledColorInput.value = btn.dataset.hex;
    if (currentLedMode !== 'off' && currentLedMode !== 'rainbow' && currentLedMode !== 'police') {
      sendCommand('led', { mode: currentLedMode, color: hexToRgb(ledColorInput.value) });
    }
  });
});
ledColorInput.addEventListener('input', function() {
  if (currentLedMode === 'solid' || currentLedMode === 'breath' || currentLedMode === 'flow' || currentLedMode === 'colorWipe') {
    sendCommand('led', { mode: currentLedMode, color: hexToRgb(ledColorInput.value) });
  }
});
ledColorInput.addEventListener('change', function() {
  if (currentLedMode !== 'off' && currentLedMode !== 'rainbow' && currentLedMode !== 'police') {
    sendCommand('led', { mode: currentLedMode, color: hexToRgb(ledColorInput.value) });
  }
});
// v1.6.17: единая точка смены режима подсветки — карточка и кнопка «Радуга»
// в статус-баре полноэкранного режима. Текущий режим хранит currentLedMode,
// его же подтверждает сервер (led_mode в статусе по WebSocket).
function setQuickOn(id, on) {
  var q = document.getElementById(id);
  if (q) q.className = 'quick-btn ' + (on ? 'on' : 'off');
}
function syncLedUI() {
  document.querySelectorAll('#led-group .gbtn').forEach(function(b) {
    b.classList.toggle('active', b.dataset.led === currentLedMode);
  });
  setQuickOn('fs-led-rainbow', currentLedMode === 'rainbow');
}
function setLedMode(mode) {
  currentLedMode = mode;
  syncLedUI();
  sendCommand('led', { mode: currentLedMode, color: hexToRgb(ledColorInput.value) });
}
document.querySelectorAll('#led-group .gbtn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    setLedMode(btn.dataset.led);
  });
});

document.querySelectorAll('#buzzer-group .gbtn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    if (btn.dataset.buzzer === 'stop') {
      sendCommand('buzzer_stop', {});
    } else {
      sendCommand('buzzer', { melody: btn.dataset.buzzer });
    }
  });
});

updateCraneArmUI();
updateCraneGripUI();

// ---- Автономные режимы (v1.6.10): Radar, Maze Exit, IR Line.
// (Auto Drive / Distance / Grab / Maze U удалены.) Режимы с оверлеем камеры
// вынесены в «Компьютерное зрение».
// Кнопка «Stop» заменена на «АВАРИЙНЫЙ СТОП» (estop) — задание v1.6.8.
document.querySelectorAll('#auto-group .gbtn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    document.querySelectorAll('#auto-group .gbtn').forEach(function(b) { b.classList.remove('active'); });
    btn.classList.add('active');
    sendCommand('auto', { func: btn.dataset.auto });
  });
});
var autoEstopBtn = document.getElementById('auto-estop');
if (autoEstopBtn) autoEstopBtn.addEventListener('click', emergencyStop);

var voiceStartBtn = document.getElementById('voice-start-btn');
var voiceStopBtn = document.getElementById('voice-stop-btn');
if (voiceStartBtn) {
  voiceStartBtn.addEventListener('click', function() {
    sendCommand('voice', { action: 'start' });
  });
}
if (voiceStopBtn) {
  voiceStopBtn.addEventListener('click', function() {
    sendCommand('voice', { action: 'stop' });
  });
}

var steadyToggle = document.getElementById('steady-toggle');
if (steadyToggle) {
  steadyToggle.addEventListener('click', function() {
    sendCommand('steady', { action: 'toggle' });
  });
}

// --- Push Mode: расталкивание препятствий клешнёй по HC-SR04 ----------------
var portedModes = {
  push:  { btn: 'push-toggle', cmd: 'push', active: false },
};

Object.keys(portedModes).forEach(function(key) {
  var m = portedModes[key];
  var btn = document.getElementById(m.btn);
  if (!btn) return;
  btn.addEventListener('click', function() {
    var action = m.active ? 'stop' : 'start';
    sendCommand(m.cmd, { action: action });
    // оптимистичное переключение — статус с сервера подтвердит/откатит
    setPortedMode(key, !m.active);
    toast(m.active ? t('toast_push_stopped') : t('toast_push_started'));
  });
});

function setPortedMode(key, active) {
  var m = portedModes[key];
  if (!m) return;
  m.active = !!active;
  var btn = document.getElementById(m.btn);
  if (btn) {
    btn.classList.toggle('active', m.active);
    btn.textContent = m.active ? t('push_btn_on') : t('push_btn_off');
  }
}

var btScanBtn = document.getElementById('bt-scan-btn');
var btAutoBtn = document.getElementById('bt-auto-btn');
var btDisconnectBtn = document.getElementById('bt-disconnect-btn');
var btDeviceList = document.getElementById('bt-device-list');
var btDevices = document.getElementById('bt-devices');
var btScanning = document.getElementById('bt-scanning');
var btSavedInfo = document.getElementById('bt-saved-info');

function btMsg(text, color) {
  // имя устройства приходит из эфира (его задаёт кто угодно рядом) — только textContent
  btDevices.textContent = '';
  var d = document.createElement('div');
  d.style.cssText = 'font-size:.75rem;padding:4px;color:' + (color || 'var(--text-2)');
  d.textContent = text;
  btDevices.appendChild(d);
  btDeviceList.style.display = '';
}

function renderBtDevices(devs) {
  btDevices.textContent = '';
  devs.forEach(function(dev) {
    var item = document.createElement('div');
    item.className = 'bt-device-item' + (dev.is_gamepad ? ' bt-gamepad' : '');
    var label = document.createElement('span');
    label.className = 'bt-device-name';
    var tags = [];
    if (dev.connected) tags.push(t('bt_tag_connected')); else if (dev.paired) tags.push(t('bt_tag_paired'));
    if (dev.rssi !== null && dev.rssi !== undefined) tags.push(dev.rssi + ' dBm');
    label.textContent = dev.name + ' (' + dev.mac + ')' + (tags.length ? ' \u00B7 ' + tags.join(', ') : '');
    var btn = document.createElement('button');
    btn.className = 'btn-sm btn-primary bt-connect-btn';
    btn.dataset.mac = dev.mac;
    btn.textContent = dev.connected ? t('bt_state_connected')
      : (dev.paired ? t('bt_state_connect') : t('bt_state_pair'));
    btn.disabled = !!dev.connected;
    btn.addEventListener('click', function() {
      var label0 = btn.textContent;
      btn.textContent = '...';
      btn.disabled = true;
      if (!dev.paired) toast(t('toast_pairing_hint'), 'info');
      fetch('/api/bt/connect', { method: 'POST', headers: authHeaders(),
        body: JSON.stringify({ mac: dev.mac, name: dev.name }) })
        .then(function(r) { return r.json(); })
        .then(function(d) {
          if (d.ok) { toast(t('toast_connected'), 'success'); btn.textContent = t('bt_state_connected'); }
          else { toast(srvMsg(d) || t('toast_conn_failed'), 'error'); btn.textContent = label0; btn.disabled = false; }
        })
        .catch(function() { toast(t('toast_conn_error'), 'error'); btn.textContent = label0; btn.disabled = false; });
    });
    item.appendChild(label);
    item.appendChild(btn);
    btDevices.appendChild(item);
  });
  btDeviceList.style.display = '';
}

btScanBtn.addEventListener('click', function() {
  if (btScanBtn.disabled) return;
  btScanBtn.disabled = true;
  btScanning.style.display = '';
  btDeviceList.style.display = 'none';
  btDevices.textContent = '';
  fetch('/api/bt/scan', { headers: authHeaders() })
    .then(function(r) { return r.json(); })
    .then(function(d) {
      btScanning.style.display = 'none';
      btScanBtn.disabled = false;
      if (d.ok === false) {
        var hint = srvMsg(d.error) || t('toast_scan_failed');
        if (d.diagnose && d.diagnose.rfkill_blocked) hint += t('toast_scan_rfkill');
        btMsg(hint, 'var(--danger)');
      } else if (d.devices && d.devices.length > 0) {
        renderBtDevices(d.devices);
      } else {
        btMsg(t('toast_scan_empty'));
      }
    })
    .catch(function() {
      btScanning.style.display = 'none';
      btScanBtn.disabled = false;
      btMsg(t('toast_scan_failed'), 'var(--danger)');
    });
});

btAutoBtn.addEventListener('click', function() {
  fetch('/api/bt/auto_connect', { method: 'POST', headers: authHeaders() }).then(function(r) { return r.json(); }).then(function(d) {
    if (d.ok) toast(t('toast_auto_connect_ok'), 'success');
    else toast(srvMsg(d.error || d.message) || t('toast_auto_connect_fail'), 'error');
  }).catch(function() { toast(t('toast_auto_connect_error'), 'error'); });
});

btDisconnectBtn.addEventListener('click', function() {
  fetch('/api/bt/disconnect', { method: 'POST', headers: authHeaders() }).then(function(r) { return r.json(); }).then(function(d) {
    if (d.ok) toast(t('toast_disconnected'), 'success');
    else toast(srvMsg(d.error) || t('toast_disconnect_failed'), 'error');
  }).catch(function() { toast(t('toast_disconnect_error'), 'error'); });
});

fetch('/api/bt/status', { headers: (function(){ var h = {}; var tok = getToken(); if (tok) h['X-Auth-Token'] = tok; return h; })() }).then(function(r) { return r.json(); }).then(function(d) {
  if (d.saved_mac && btSavedInfo) {
    btSavedInfo.textContent = t('bt_saved_fmt', {s: d.saved_mac});
  }
}).catch(function() {});

function getLogLevel(text) {
  if (!text) return 'debug';
  var up = text.toUpperCase();
  if (up.indexOf('| ERROR') !== -1 || up.indexOf('[ERROR]') !== -1) return 'error';
  if (up.indexOf('| WARNING') !== -1 || up.indexOf('| WARN') !== -1 || up.indexOf('[WARN') !== -1) return 'warn';
  if (up.indexOf('| DEBUG') !== -1 || up.indexOf('[DEBUG]') !== -1) return 'debug';
  if (up.indexOf('| INFO') !== -1 || up.indexOf('[INFO]') !== -1) return 'info';
  return 'info';
}

var MAX_CONSOLE_LINES = 300;
var CONSOLE_HISTORY_LINES = 250;

function appendConsoleLine(text, ts) {
  var output = document.getElementById('console-output');
  if (!output) return;
  var level = getLogLevel(text);
  logCounts[level] = (logCounts[level] || 0) + 1;
  // пока вкладка Console не активна — только счётчики: DOM консоли
  // на телефоне не растёт из-за фоновых логов прошивки
  var consoleTab = document.getElementById('content-console');
  if (consoleTab && consoleTab.classList.contains('active')) {
    var line = document.createElement('div');
    line.className = 'log-line log-' + level;
    line.dataset.level = level;
    if (ts) {
      var d = new Date(ts * 1000);
      text = d.toLocaleTimeString() + ' ' + text;
    }
    line.textContent = text;
    line.style.display = logFilters[level] ? '' : 'none';
    output.appendChild(line);
    while (output.children.length > MAX_CONSOLE_LINES) {
      output.removeChild(output.firstChild);
    }
    if (consoleAutoScroll) output.scrollTop = output.scrollHeight;
    var countEl = document.getElementById('console-line-count');
    if (countEl) countEl.textContent = tn('console_lines', output.children.length);
  }
  updateLogCounters();
}

function updateLogCounters() {
  ['info', 'warn', 'error', 'debug'].forEach(function(level) {
    var el = document.getElementById('log-count-' + level);
    if (el) el.textContent = logCounts[level] || 0;
  });
}

function applyLogFilters() {
  var output = document.getElementById('console-output');
  if (!output) return;
  output.querySelectorAll('.log-line').forEach(function(line) {
    var level = line.dataset.level || 'info';
    line.style.display = logFilters[level] ? '' : 'none';
  });
}

function applyLogSort() {
  var output = document.getElementById('console-output');
  if (!output) return;
  var lines = Array.from(output.querySelectorAll('.log-line'));
  var levelOrder = { error: 0, warn: 1, info: 2, debug: 3 };
  if (logSortMode === 'level') {
    lines.sort(function(a, b) {
      var la = levelOrder.hasOwnProperty(a.dataset.level) ? levelOrder[a.dataset.level] : 2;
      var lb = levelOrder.hasOwnProperty(b.dataset.level) ? levelOrder[b.dataset.level] : 2;
      return la - lb;
    });
    lines.forEach(function(line) { output.appendChild(line); });
  }
}

document.querySelectorAll('.log-filter-btn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    var level = btn.dataset.level;
    logFilters[level] = !logFilters[level];
    btn.classList.toggle('active', logFilters[level]);
    applyLogFilters();
  });
});

document.getElementById('log-sort-select').addEventListener('change', function() {
  logSortMode = this.value;
  applyLogSort();
});

document.getElementById('console-autoscroll').addEventListener('change', function() {
  consoleAutoScroll = this.checked;
});

document.getElementById('console-clear-btn').addEventListener('click', function() {
  var output = document.getElementById('console-output');
  output.innerHTML = '';
  logCounts = { info: 0, warn: 0, error: 0, debug: 0 };
  updateLogCounters();
  var countEl = document.getElementById('console-line-count');
  if (countEl) countEl.textContent = tn('console_lines', 0);
  sendCommand('clear_log', {});
});


// ============================ Миссии ============================
var missionSel = document.getElementById('mission-select');
var missionState = {active: false, recording: false, has_path: false};

function refreshMissions() { sendCommand('mission', {action: 'list'}); }

function renderMissionList(list) {
  if (!missionSel) return;
  var prev = missionSel.value;
  missionSel.innerHTML = '';
  list.forEach(function(m) {
    var o = document.createElement('option');
    o.value = m.name;
    o.dataset.builtin = m.builtin ? '1' : '0';
    o.textContent = tn('mission_steps', m.steps, {s: missionLabel(m.name), sec: m.sec}) + (m.builtin ? '' : ' *');
    missionSel.appendChild(o);
  });
  if (prev) missionSel.value = prev;
  updateMissionButtons();
}

function updateMissionButtons() {
  var st = missionState;
  var sel = missionSel && missionSel.options[missionSel.selectedIndex];
  document.getElementById('mission-start').disabled = st.active || st.recording || !sel;
  document.getElementById('mission-stop').disabled = !st.active;
  document.getElementById('mission-home').disabled = st.active || st.recording || !st.has_path;
  document.getElementById('mission-rec').textContent = st.recording ? t('mission_rec_stop') : t('mission_rec');
  document.getElementById('mission-rec').dataset.rec = st.recording ? '1' : '0';
  document.getElementById('mission-del').style.display =
    (sel && sel.dataset.builtin === '0') ? '' : 'none';
}

function renderMissionStatus(s) {
  if (!s) return;
  ['active', 'recording', 'has_path'].forEach(function(k) {
    if (s[k] !== undefined) missionState[k] = !!s[k];
  });
  var el = document.getElementById('mission-status');
  if (el) {
    var txt = t('mission_idle'), st = s.state || 'idle';
    if (missionState.recording) txt = t('mission_txt_recording_fmt', {n: s.rec_events || 0});
    else if (missionState.active) txt = t('mission_txt_running_fmt', {s: missionLabel(s.name || ''), done: s.done || 0, n: s.total || 0});
    else if (st === 'done') txt = t('mission_txt_done_fmt', {s: missionLabel(s.name || '')});
    else if (st === 'stopped') txt = t('mission_txt_stopped');
    else if (st === 'obstacle') txt = t('mission_txt_obstacle');
    else if (st === 'error') txt = t('mission_txt_error_fmt', {s: s.error ? srvMsg(s.error) : '?'});
    el.textContent = txt;
    el.dataset.state = missionState.active ? 'running'
      : (missionState.recording ? 'recording' : st);
  }
  updateMissionButtons();
}

document.getElementById('mission-start').addEventListener('click', function() {
  if (missionSel && missionSel.value) sendCommand('mission', {action: 'start', name: missionSel.value});
});
document.getElementById('mission-stop').addEventListener('click', function() {
  sendCommand('mission', {action: 'stop'});
});
document.getElementById('mission-home').addEventListener('click', function() {
  sendCommand('mission', {action: 'return_home'});
});
document.getElementById('mission-rec').addEventListener('click', function() {
  if (!missionState.recording) {
    sendCommand('mission', {action: 'record_start'});
  } else {
    var name = '';
    try { name = (window.prompt(t('mission_prompt_save'), '') || '').trim(); } catch (e) {}
    sendCommand('mission', {action: 'record_stop', save_as: name});
  }
});
document.getElementById('mission-del').addEventListener('click', function() {
  if (missionSel && missionSel.value &&
      (!window.confirm || window.confirm(t('mission_confirm_delete', {s: missionSel.value})))) {
    sendCommand('mission', {action: 'delete', name: missionSel.value});
  }
});
if (missionSel) missionSel.addEventListener('change', updateMissionButtons);

// ============================ Обновление ============================
function updMsg(text, state) {
  var el = document.getElementById('upd-status');
  el.textContent = text;
  el.dataset.state = state || '';
}

function loadUpdateInfo() {
  return fetch('/api/update/info', {headers: authHeaders()})
    .then(function(r) { return r.json(); })
    .then(function(i) {
      if (!i || !i.ok) return i;
      document.getElementById('upd-version').textContent = 'v' + i.version;
      var sel = document.getElementById('upd-backups');
      sel.innerHTML = '';
      i.backups.forEach(function(b) {
        var o = document.createElement('option');
        o.value = b.name;
        o.textContent = b.name.replace(/^backup_|\.tar\.gz$/g, '') + ' (' + Math.round(b.size / 1024) + ' KB)';
        sel.appendChild(o);
      });
      document.getElementById('upd-rollback').disabled = !i.backups.length;
      if (i.pending) updMsg(t('upd_pending'), 'running');
      return i;
    })
    .catch(function() {});
}

// После установки сервис перезапускается: ждём возвращения и перезагружаем страницу
function waitForRestart(expectVersion) {
  updMsg(t('upd_installed'), 'running');
  var tries = 0;
  var timer = setInterval(function() {
    if (++tries > 60) { clearInterval(timer); updMsg(t('upd_timeout'), 'error'); return; }
    fetch('/api/update/info', {headers: authHeaders(), cache: 'no-store'})
      .then(function(r) { return r.json(); })
      .then(function(i) {
        if (i && i.ok && (!expectVersion || i.version === expectVersion)) { clearInterval(timer); location.reload(); }
      })
      .catch(function() {});
  }, 2000);
}

function updateResult(r) {
  if (!r || !r.ok) { updMsg(t('upd_failed', {s: (r && r.error) ? srvMsg(r.error) : '?'}), 'error'); return; }
  var note = (r.config_changed && r.config_changed.length)
    ? t('upd_config_note', {s: r.config_changed.slice(0, 6).join(', ')}) : '';
  if (r.restarting) { updMsg(t('upd_updated_fmt', {a: r.from, b: r.to}) + note, 'running'); waitForRestart(r.to); }
  else updMsg(t('upd_updated_fmt', {a: r.from, b: r.to}) + t('upd_manual_restart') + note, 'done');
  loadUpdateInfo();
}

// Кастомный выбор файла: показываем имя выбранного архива в псевдо-кнопке
var updFileInput = document.getElementById('upd-file');
if (updFileInput) {
  updFileInput.addEventListener('change', function() {
    var nameEl = document.getElementById('upd-file-name');
    if (nameEl) nameEl.textContent = this.files.length ? this.files[0].name : t('upd_choose');
  });
}

document.getElementById('upd-go').addEventListener('click', function() {
  var f = document.getElementById('upd-file').files[0];
  if (!f) { updMsg(t('upd_choose_first'), 'error'); return; }
  if (window.confirm && !window.confirm(t('upd_install_confirm', {s: f.name}))) return;
  var xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/update');
  var h = authHeaders();
  Object.keys(h).forEach(function(k) { if (k.toLowerCase() !== 'content-type') xhr.setRequestHeader(k, h[k]); });
  xhr.upload.onprogress = function(e) {
    if (e.lengthComputable) updMsg(t('upd_uploading', {n: Math.round(e.loaded * 100 / e.total)}), 'running');
  };
  xhr.onload = function() {
    var r = null;
    try { r = JSON.parse(xhr.responseText); } catch (e) {}
    if (xhr.status === 401) { handleUnauthorized(); return; }
    if (xhr.status === 409) { updMsg(t('upd_not_driver'), 'error'); return; }
    updateResult(r);
  };
  xhr.onerror = function() { updMsg(t('upd_upload_lost'), 'error'); };
  var fd = new FormData();
  fd.append('file', f);
  updMsg(t('upd_uploading', {n: 0}), 'running');
  xhr.send(fd);
});

document.getElementById('upd-rollback').addEventListener('click', function() {
  var name = document.getElementById('upd-backups').value;
  if (!name || (window.confirm && !window.confirm(t('upd_rollback_confirm', {s: name})))) return;
  fetch('/api/update/rollback', {method: 'POST', headers: authHeaders(), body: JSON.stringify({name: name})})
    .then(function(r) { return r.json(); })
    .then(updateResult)
    .catch(function() { updMsg(t('upd_rollback_failed'), 'error'); });
});

// ==================== Обновления с GitHub (v1.6.13) ====================
// Шаг 1 меню: «Проверить» сравнивает локальную версию с версией в
// репозитории jsck37/adeept_picarpro_v1; если есть новее — шаг предлагает
// скачать архив прямо с GitHub и установить (интернет должен быть включён).
function ghInfo(text, state) {
  var el = document.getElementById('upd-gh-info');
  if (!el) return;
  el.textContent = text;
  el.dataset.state = state || '';
}

var updCheckBtn = document.getElementById('upd-check');
if (updCheckBtn) {
  updCheckBtn.addEventListener('click', function() {
    ghInfo(t('upd_gh_checking'), 'running');
    updCheckBtn.disabled = true;
    fetch('/api/update/check', {headers: authHeaders(), cache: 'no-store'})
      .then(function(r) { return r.json(); })
      .then(function(r) {
        updCheckBtn.disabled = false;
        var inst = document.getElementById('upd-gh-install');
        if (!r || !r.ok) {
          ghInfo(t('upd_gh_failed', {s: (r && r.error) ? srvMsg(r.error) : '?'}), 'error');
          if (inst) inst.hidden = true;
          return;
        }
        if (!r.internet) {
          ghInfo(t('upd_gh_no_internet'), 'error');
          if (inst) inst.hidden = true;
          return;
        }
        window._ghRepoUrl = r.repo || 'GitHub';
        if (r.update_available) {
          ghInfo(t('upd_gh_available', {a: r.current, b: r.remote}), 'running');
          if (inst) inst.hidden = false;
        } else {
          ghInfo(r.message || t('upd_gh_uptodate', {a: r.current}), 'done');
          if (inst) inst.hidden = true;
        }
      })
      .catch(function() {
        updCheckBtn.disabled = false;
        ghInfo(t('upd_gh_failed', {s: ''}), 'error');
      });
  });
}

var updGhInstallBtn = document.getElementById('upd-gh-install');
if (updGhInstallBtn) {
  updGhInstallBtn.addEventListener('click', function() {
    if (window.confirm && !window.confirm(t('upd_gh_install_confirm', {s: window._ghRepoUrl || 'GitHub'}))) return;
    updMsg(t('upd_gh_downloading'), 'running');
    fetch('/api/update/github', {method: 'POST', headers: authHeaders()})
      .then(function(r) { return r.json(); })
      .then(function(r) {
        if (r && r.ok) { loadUpdateInfo(); }
        updateResult(r);
      })
      .catch(function() { updMsg(t('upd_upload_lost'), 'error'); });
  });
}

loadUpdateInfo();

// ---- переключатель языка (RU по умолчанию / EN) ----
var langRuBtn = document.getElementById('lang-ru');
var langEnBtn = document.getElementById('lang-en');
if (langRuBtn) langRuBtn.addEventListener('click', function() { setLang('ru'); });
if (langEnBtn) langEnBtn.addEventListener('click', function() { setLang('en'); });

// ---- быстрые кнопки мини статус-бара полноэкранного режима ----
var fsHlMain = document.getElementById('fs-hl-main');
if (fsHlMain) fsHlMain.addEventListener('click', toggleHeadlight);
var fsHlSide = document.getElementById('fs-hl-side');
if (fsHlSide) fsHlSide.addEventListener('click', toggleSideLights);
var fsBuzzer = document.getElementById('fs-buzzer');
if (fsBuzzer) {
  fsBuzzer.addEventListener('click', function() {
    sendCommand('buzzer', { melody: 'beep' });
    // короткая вспышка — гудок мгновенный, состояния не хранит
    fsBuzzer.classList.add('on');
    setTimeout(function() { fsBuzzer.classList.remove('on'); }, 300);
  });
}
var fsCraneArm = document.getElementById('fs-crane-arm');
if (fsCraneArm) fsCraneArm.addEventListener('click', toggleCraneArm);
// v1.6.17: «Радуга» нижней подсветки (WS2812) и YOLO в статус-баре. Повторный
// тап по активной кнопке выключает режим; состояние подтверждает сервер.
var fsLedRainbow = document.getElementById('fs-led-rainbow');
if (fsLedRainbow) {
  fsLedRainbow.addEventListener('click', function() {
    setLedMode(currentLedMode === 'rainbow' ? 'off' : 'rainbow');
  });
}
var fsYolo = document.getElementById('fs-yolo');
if (fsYolo) {
  fsYolo.addEventListener('click', function() {
    setCvMode(currentCvMode === 'yoloSeg' ? 'none' : 'yoloSeg');
  });
}

// кнопки шапки
document.getElementById('estop-btn').addEventListener('click', emergencyStop);
[document.getElementById('take-control-btn'), document.getElementById('take-control-banner-btn')]
  .forEach(function(b) {
    if (b) b.addEventListener('click', function() { sendCommand('take_control', {}); setDriver(CLIENT_ID); });
  });
document.querySelectorAll('.tab-btn').forEach(function(b) {
  b.addEventListener('click', function() { setTimeout(reportView, 0); });
});
// высота липкой статус-панели нужна CSS (липкое видео на телефоне)
(function() {
  var sb = document.getElementById('sticky-top') || document.getElementById('status-bar');
  function setH() { document.documentElement.style.setProperty('--sb-h', sb.offsetHeight + 'px'); }
  setH();
  if (window.ResizeObserver) new ResizeObserver(setH).observe(sb);
  else window.addEventListener('resize', setH);
})();

// ==== v1.6.15: вкладка «Админ» ============================================
// Пароль config.ADMIN_PASSWORD -> X-Admin-Token (sessionStorage). Две
// секции: редактор конфига (правки пишутся в config_local.py, применяются
// перезапуском сервиса) и устройства Wi-Fi (временные блокировки iptables
// по MAC с таймаутом).

var ADM_TOK_KEY = 'admin_token';
function admToken() {
  try { return sessionStorage.getItem(ADM_TOK_KEY) || ''; } catch (e) { return ''; }
}
function admSetToken(v) {
  try {
    if (v) sessionStorage.setItem(ADM_TOK_KEY, v);
    else sessionStorage.removeItem(ADM_TOK_KEY);
  } catch (e) {}
}
function admHeaders() {
  var h = {'Content-Type': 'application/json'};
  if (admToken()) h['X-Admin-Token'] = admToken();
  return h;
}
function admFetch(url, opts, cb) {
  opts = opts || {};
  opts.headers = Object.assign(admHeaders(), opts.headers || {});
  fetch(url, opts).then(function(r) {
    return r.json().then(function(j) { return {s: r.status, j: j}; },
                         function() { return {s: r.status, j: {}}; });
  }).then(function(r) {
    if (r.s === 403 && r.j && r.j.error === 'admin_auth_required') admShowGate();
    cb(r.j || {ok: false, error: 'network'}, r.s);
  }).catch(function() { cb({ok: false, error: 'network'}); });
}

var admCfgEntries = [];   // снимок с сервера [{key,type,value}]
var admCfgDirty = {};     // key -> новое значение (JSON-типы)

function admShowGate() {
  admSetToken('');
  var gate = document.getElementById('adm-gate');
  var panel = document.getElementById('adm-panel');
  if (gate) gate.hidden = false;
  if (panel) panel.hidden = true;
}
function admShowPanel() {
  var gate = document.getElementById('adm-gate');
  var panel = document.getElementById('adm-panel');
  if (gate) gate.hidden = true;
  if (panel) panel.hidden = false;
}

function admRenderConfig() {
  var list = document.getElementById('adm-cfg-list');
  if (!list) return;
  var q = (document.getElementById('adm-cfg-search').value || '').toLowerCase();
  list.textContent = '';
  admCfgEntries.forEach(function(e) {
    if (q && e.key.toLowerCase().indexOf(q) === -1) return;
    var row = document.createElement('div');
    row.className = 'adm-row' + (e.key in admCfgDirty ? ' adm-row-dirty' : '');
    var lab = document.createElement('label');
    lab.className = 'adm-row-key';
    lab.textContent = e.key;
    lab.title = e.type;
    row.appendChild(lab);
    var inp;
    if (e.type === 'bool') {
      inp = document.createElement('input');
      inp.type = 'checkbox';
      inp.checked = !!e.value;
      inp.addEventListener('change', function() {
        admCfgDirty[e.key] = inp.checked;
        row.classList.add('adm-row-dirty');
      });
    } else if (e.type === 'int' || e.type === 'float') {
      inp = document.createElement('input');
      inp.type = 'number';
      if (e.type === 'float') inp.step = 'any';
      inp.value = e.value;
      inp.addEventListener('change', function() {
        var v = e.type === 'int' ? parseInt(inp.value, 10) : parseFloat(inp.value);
        if (isNaN(v)) { row.classList.add('adm-row-bad'); return; }
        row.classList.remove('adm-row-bad');
        admCfgDirty[e.key] = v;
        row.classList.add('adm-row-dirty');
      });
    } else {
      inp = document.createElement(e.type === 'dict' ? 'textarea' : 'input');
      if (e.type === 'dict') { inp.rows = 2; inp.className = 'adm-json'; }
      inp.value = e.type === 'str' ? e.value : JSON.stringify(e.value);
      inp.addEventListener('change', function() {
        try {
          var v = e.type === 'str' ? inp.value : JSON.parse(inp.value);
          row.classList.remove('adm-row-bad');
          admCfgDirty[e.key] = v;
          row.classList.add('adm-row-dirty');
        } catch (err) { row.classList.add('adm-row-bad'); }
      });
    }
    inp.className = 'adm-row-input' + (inp.className ? ' ' + inp.className : '');
    row.appendChild(inp);
    list.appendChild(row);
  });
}

function admLoadConfig() {
  admFetch('/api/admin/config', {}, function(j) {
    if (!j.ok) return;
    admCfgEntries = j.entries || [];
    admCfgDirty = {};
    admRenderConfig();
  });
}

function admSaveConfig() {
  if (!Object.keys(admCfgDirty).length) {
    var st = document.getElementById('adm-cfg-status');
    if (st) st.textContent = t('adm_cfg_no_changes');
    return;
  }
  var btn = document.getElementById('adm-cfg-save');
  if (btn) btn.disabled = true;
  admFetch('/api/admin/config', {method: 'POST', body: JSON.stringify({values: admCfgDirty})},
    function(j) {
      if (btn) btn.disabled = false;
      var st = document.getElementById('adm-cfg-status');
      if (st) {
        if (j.applied > 0) {
          var keys = (j.keys || []).join(', ');
          st.textContent = t('adm_cfg_saved') + (keys ? ': ' + keys : '')
            + (j.errors && j.errors.length ? (' | ' + j.errors.join('; ')) : '');
        } else {
          st.textContent = (j.errors || []).join('; ') || t('adm_cfg_no_changes');
        }
      }
      admLoadConfig();
    });
}

function admRestart() {
  if (!window.confirm(t('adm_restart_confirm'))) return;
  var btn = document.getElementById('adm-restart');
  if (btn) btn.disabled = true;
  admFetch('/api/admin/restart', {method: 'POST'}, function(j) {
    if (btn) btn.disabled = false;
    var st = document.getElementById('adm-cfg-status');
    if (st) st.textContent = j.ok ? t('adm_restart_ok') : (j.error || 'error');
    if (j.ok) setTimeout(function() { window.location.reload(); }, 4000);
  });
}

function admLoadDevices() {
  admFetch('/api/admin/devices', {}, function(j) {
    if (!j.ok) return;
    admRenderDevices(j.clients || [], j.blocked || {}, j.now || 0);
  });
}

// v1.6.16: активное время устройства в человеческом виде («2ч 05м», «38с»)
function fmtActiveTime(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  var d = Math.floor(sec / 86400);
  var h = Math.floor((sec % 86400) / 3600);
  var m = Math.floor((sec % 3600) / 60);
  var s = sec % 60;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  if (d > 0) return d + t('adm_act_d') + ' ' + h + t('adm_act_h');
  if (h > 0) return h + t('adm_act_h') + ' ' + pad(m) + t('adm_act_m');
  if (m > 0) return m + t('adm_act_m') + ' ' + pad(s) + t('adm_act_s');
  return s + t('adm_act_s');
}

function admRenderDevices(clients, blocked, now) {
  var tb = document.getElementById('adm-dev-tbody');
  if (!tb) return;
  tb.textContent = '';
  var status = document.getElementById('adm-dev-status');
  if (!clients.length) {
    var tr0 = document.createElement('tr');
    var td0 = document.createElement('td');
    td0.colSpan = 7;
    td0.className = 'adm-empty';
    td0.textContent = t('adm_dev_empty');
    tr0.appendChild(td0);
    tb.appendChild(tr0);
    if (status) status.textContent = t('adm_dev_status_default');
    return;
  }
  clients.forEach(function(c) {
    var b = blocked[c.mac];
    var tr = document.createElement('tr');
    if (b) tr.className = 'adm-row-blocked';
    // v1.6.16: имя — редактируемое (ручное помечается); активное время —
    // «всего в сети», в подсказке — сессия, всего и дата первой связи.
    var dispName = c.hostname || '\u2014';
    var tdn = document.createElement('td');
    var nameBtn = document.createElement('button');
    nameBtn.type = 'button';
    nameBtn.className = 'adm-name-btn';
    nameBtn.title = t('adm_rename_hint');
    nameBtn.textContent = (c.manual_name ? '\u270e ' : '') + dispName;
    nameBtn.addEventListener('click', function() {
      var entered = window.prompt(t('adm_rename_prompt'), c.hostname || '');
      if (entered === null) return;           // отмена
      admFetch('/api/admin/device_name', {method: 'POST',
        body: JSON.stringify({mac: c.mac, name: entered})},
        function(j) {
          var st = document.getElementById('adm-dev-status');
          if (st) st.textContent = j.ok ? t('adm_rename_done')
                                        : (j.error || 'error');
          if (j.ok) admLoadDevices();
        });
    });
    tdn.appendChild(nameBtn);
    tr.appendChild(tdn);
    [c.ip || '\u2014', c.mac,
     (c.signal_dbm === null || c.signal_dbm === undefined) ? '\u2014' : c.signal_dbm + ' dBm'
    ].forEach(function(txt) {
      var td = document.createElement('td');
      td.textContent = txt;
      tr.appendChild(td);
    });
    // v1.6.16: активное время — «всего в сети»; в подсказке — сессия,
    // общий счётчик и дата первой связи.
    var tdActive = document.createElement('td');
    tdActive.className = 'adm-col-active';
    if (c.active_s > 0 || c.session_s > 0) {
      var tip = t('adm_active_total') + ': ' + fmtActiveTime(c.active_s || 0);
      if (c.session_s > 0) {
        tip += ' \u00b7 ' + t('adm_active_session') + ': '
             + fmtActiveTime(c.session_s);
      }
      if (c.first_seen) {
        tip += ' \u00b7 ' + t('adm_active_since') + ': '
             + new Date(c.first_seen * 1000).toLocaleString();
      }
      tdActive.textContent = fmtActiveTime(c.active_s || 0);
      tdActive.title = tip;
    } else {
      tdActive.textContent = '\u2014';
      tdActive.title = t('adm_active_unknown');
    }
    tr.appendChild(tdActive);
    [b ? t('adm_dev_blocked')
        + (b.remaining_s ? ' \u00b7 ' + Math.ceil(b.remaining_s / 60) + ' ' + t('adm_min_unit') : '')
       : t('adm_dev_online')
    ].forEach(function(txt) {
      var td = document.createElement('td');
      td.textContent = txt;
      tr.appendChild(td);
    });
    var tda = document.createElement('td');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ms-chip' + (b ? ' adm-unblock-btn' : '');
    btn.textContent = b ? t('adm_unblock') : t('adm_block');
    btn.addEventListener('click', function() {
      if (b) {
        admFetch('/api/admin/unblock', {method: 'POST', body: JSON.stringify({mac: c.mac})},
          function(j) { if (j.ok) admLoadDevices(); });
      } else {
        if (!window.confirm(t('adm_block_confirm') + ' ' + c.mac + '?')) return;
        var mins = parseInt(document.getElementById('adm-block-min').value, 10) || 0;
        admFetch('/api/admin/block', {method: 'POST',
          body: JSON.stringify({mac: c.mac, minutes: mins})},
          function(j) {
            var st = document.getElementById('adm-dev-status');
            if (st) st.textContent = j.ok ? t('adm_block_done') : (j.error || 'error');
            if (j.ok) admLoadDevices();
          });
      }
    });
    tda.appendChild(btn);
    tr.appendChild(tda);
    tb.appendChild(tr);
  });
}

function adminInit() {
  var pass = document.getElementById('adm-pass');
  var loginBtn = document.getElementById('adm-login');
  function doLogin() {
    if (!pass || !pass.value) return;
    if (loginBtn) loginBtn.disabled = true;
    admFetch('/api/admin/login', {method: 'POST',
      body: JSON.stringify({password: pass.value})}, function(j, s) {
      if (loginBtn) loginBtn.disabled = false;
      var st = document.getElementById('adm-gate-status');
      if (j.ok) {
        pass.value = '';
        admSetToken(j.token);
        admShowPanel();
        admLoadConfig();
        admLoadDevices();
      } else if (j.error === 'login_locked') {
        if (st) st.textContent = t('adm_err_locked')
          + ' ' + (j.retry_after_s || 60) + ' ' + t('adm_sec');
      } else {
        if (st) st.textContent = t('adm_err_wrong');
      }
    });
  }
  if (loginBtn) loginBtn.addEventListener('click', doLogin);
  if (pass) pass.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') doLogin();
  });
  var logoutBtn = document.getElementById('adm-logout');
  if (logoutBtn) logoutBtn.addEventListener('click', function() {
    admFetch('/api/admin/logout', {method: 'POST'}, function() { admShowGate(); });
  });
  var saveBtn = document.getElementById('adm-cfg-save');
  if (saveBtn) saveBtn.addEventListener('click', admSaveConfig);
  var reloadBtn = document.getElementById('adm-cfg-reload');
  if (reloadBtn) reloadBtn.addEventListener('click', admLoadConfig);
  var search = document.getElementById('adm-cfg-search');
  if (search) search.addEventListener('input', admRenderConfig);
  var restartBtn = document.getElementById('adm-restart');
  if (restartBtn) restartBtn.addEventListener('click', admRestart);
  var devBtn = document.getElementById('adm-dev-refresh');
  if (devBtn) devBtn.addEventListener('click', admLoadDevices);

  // вход был раньше (в этой сессии браузера) — сразу открываем панель
  if (admToken()) {
    admShowPanel();
    admLoadConfig();
    admLoadDevices();
  }
  // автообновление списка устройств, пока открыта вкладка «Админ»
  setInterval(function() {
    var c = document.getElementById('content-admin');
    if (c && c.classList.contains('active') && admToken()) admLoadDevices();
  }, 15000);
}

// ---- инициализация ----
setLang(LANG);          // применяет словарь и подсвечивает активный язык
restoreCollapsed();
wsConnect();
fetchConsoleHistory();
updateVideoFeed();
adminInit();            // v1.6.15: вкладка «Админ» (конфиг + отключение клиентов)
