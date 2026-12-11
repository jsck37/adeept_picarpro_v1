/* PiCar Pro — ранний запуск режима управления (v1.6.17).
 * Отдельный файл в <head> (как theme.js): CSP запрещает inline-скрипты.
 *
 * Решает ДО первой отрисовки, что страница с телефона открывается сразу
 * режимом управления во весь экран и в горизонтальной раскладке. Раньше
 * класс вешал app.js в конце <body>: на медленном телефоне обычная панель
 * успевала мелькнуть в портрете и тут же сменяться повёрнутым управлением.
 *
 * Условие то же, что в авто-входе app.js (сам режим включают app.js и
 * style.css по этим классам: переносят видео, вешают джойстики): тач-устройство
 * (pointer: coarse) и либо страница не выходила из режима вручную
 * (localStorage autoDrive), либо её открыло окно captive portal (?portal=1
 * ставит redirect-сервер порта 80, см. network.py).
 *
 * portal-ui — страницу открыло именно СИСТЕМНОЕ окно портала (Android WebView
 * с «wv» в UA, мини-браузер iOS), а не браузер: под его раскладкой остаётся
 * место под плашку «Открыть в браузер» (её показывает app.js).
 * Если app.js не ответил за 3 с — классы снимаются, чтобы не оставить
 * пустой экран. */
(function () {
  try {
    var coarse = false;
    try { coarse = window.matchMedia('(pointer: coarse)').matches; } catch (e) {}
    if (!coarse) return;
    var portal = /(^|[?&])portal=1(?:&|$)/.test(location.search);
    var ua = navigator.userAgent || '';
    // в окне портала вручную вышли из режима — авто-вход не навязываем
    var portalOff = false;
    try { portalOff = sessionStorage.getItem('picarpro_portal_drive') === '0'; } catch (e) {}
    if (portal && !portalOff) {
      // вышли из режима в этом окне — плашка не понадобится, запас не нужен
      var kind = /\bwv\b/.test(ua) ? 'android'
        : ((/(iPhone|iPod|iPad)/.test(ua) || /\bMacintosh\b/.test(ua)) ? 'ios' : 'browser');
      if (kind !== 'browser') document.documentElement.classList.add('portal-ui');
    }
    var want = '1';
    try { want = localStorage.getItem('autoDrive'); } catch (e) {}
    if ((portal && !portalOff) || want !== '0') {
      document.documentElement.classList.add('drive-boot');
      setTimeout(function () {
        if (!document.body.classList.contains('drive-mode')) {
          document.documentElement.classList.remove('drive-boot');
        }
      }, 3000);
    }
  } catch (e) {}
})();
