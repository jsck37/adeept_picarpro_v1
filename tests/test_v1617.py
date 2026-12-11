"""v1.6.17: окно captive portal («Регистрация в сети») — кнопка «Открыть в
браузер», повёрнутая раскладка управления до перехода в браузер и «запас
прокрутки» (системное окно обновляло страницу жестом вниз); в полноэкранном
режиме — быстрые кнопки «Радуга» (нижняя подсветка WS2812) и «YOLO»."""
import gzip
import re

import pytest

NEW_KEYS = [
    'q_rainbow_title', 'q_yolo', 'q_yolo_title',
    'portal_title', 'portal_open_browser', 'portal_android_hint',
    'portal_android_manual', 'portal_ios_manual', 'portal_copy',
    'portal_copied_fmt', 'portal_copy_select', 'portal_close',
]


@pytest.fixture
def app(clean_state, monkeypatch):
    monkeypatch.setenv('PICARPRO_SECRET_KEY', 'test-secret')
    monkeypatch.setattr('config.AUTH_TOKEN', '')
    import picarpro.web.auth as auth_mod
    monkeypatch.setattr(auth_mod, 'AUTH_TOKEN', '')
    from picarpro.web.app import create_app
    application = create_app(clean_state)
    application.config['TESTING'] = True
    return application


@pytest.fixture
def client(app):
    return app.test_client()


def call(state, cmd, params=None):
    from picarpro.commands import process
    return process(state, {'cmd': cmd, 'params': params or {}})


def text(client, path):
    rv = client.get(path)
    assert rv.status_code == 200
    return rv.data.decode('utf-8')


class TestPortalMark:
    """Проверка связности ОС получает адрес с меткой ?portal=1: так страница
    узнаёт, что её открыло системное окно входа в сеть."""

    def test_probes_marked(self, monkeypatch):
        from picarpro.network import PORTAL_MARK, portal_location
        assert PORTAL_MARK == '?portal=1'
        monkeypatch.setattr('picarpro.network.get_ap_ip', lambda: '10.42.0.1')
        assert portal_location('/generate_204', '', 5000, portal=True) \
            == 'http://10.42.0.1:5000/?portal=1'

    def test_ordinary_request_not_marked(self, monkeypatch):
        from picarpro.network import portal_location
        monkeypatch.setattr('picarpro.network.get_ap_ip', lambda: '10.42.0.1')
        assert portal_location('/main.html', '', 5000) == 'http://10.42.0.1:5000/main.html'

    def test_mark_keeps_root_public(self, client):
        """Метка — query string, путь остаётся «/» (он в PUBLIC_PREFIXES)."""
        rv = client.get('/?portal=1')
        assert rv.status_code == 200
        assert 'id="portal-banner"' in rv.data.decode('utf-8')


class TestBootJs:
    """boot.js — ранний вход в режим управления до первой отрисовки."""

    def test_boot_js_served(self, client):
        rv = client.get('/boot.js')
        assert rv.status_code == 200
        assert rv.mimetype == 'application/javascript'
        assert 'no-cache' in rv.headers['Cache-Control']      # после обновления — сразу новая версия
        assert 'drive-boot' in rv.data.decode('utf-8')

    def test_boot_js_gzip(self, client):
        plain = client.get('/boot.js').data
        rv = client.get('/boot.js', headers={'Accept-Encoding': 'gzip'})
        assert rv.headers.get('Content-Encoding') == 'gzip'
        assert gzip.decompress(rv.data) == plain

    def test_boot_js_in_head_before_css_and_app(self, client):
        html = text(client, '/')
        head = html[:html.index('</head>')]
        assert '<script src="boot.js"></script>' in head
        assert head.index('theme.js') < head.index('boot.js') < head.index('style.css')
        assert html.index('boot.js') < html.index('app.js')

    def test_boot_js_early_classes(self, client):
        js = text(client, '/boot.js')
        # тот же критерий, что у авто-входа app.js: тач-устройство и (окно
        # портала либо пользователь не отказывался от авто-режима)
        assert "matchMedia('(pointer: coarse)')" in js
        assert "localStorage.getItem('autoDrive')" in js
        assert "sessionStorage.getItem('picarpro_portal_drive')" in js
        assert "classList.add('drive-boot')" in js
        assert "classList.add('portal-ui')" in js
        # страховка: app.js не ответил — класс снимается, экран не остаётся пустым
        assert '3000' in js and "classList.remove('drive-boot')" in js

    def test_no_inline_scripts(self, client):
        """CSP (default-src 'self') без 'unsafe-inline' для скриптов: только внешние файлы."""
        html = text(client, '/')
        tags = re.findall(r'<script\b[^>]*>', html)
        assert tags, 'в разметке нет ни одного <script>'
        for tag in tags:
            assert ' src="' in tag, 'inline-скрипт заблокируется CSP: ' + tag


class TestStaticOpenWithToken:
    """При заданном AUTH_TOKEN тег <script> не может прислать токен: все файлы
    панели должны быть открыты. v1.6.17 закрывает дыру, из-за которой theme.js,
    panel-core.js и словари не грузились."""

    @pytest.fixture
    def auth_app(self, clean_state, monkeypatch):
        monkeypatch.setenv('PICARPRO_SECRET_KEY', 'test-secret')
        import picarpro.web.auth as auth_mod
        monkeypatch.setattr(auth_mod, 'AUTH_TOKEN', 'secret-token-123')
        monkeypatch.setattr('picarpro.web.app.token_required', lambda: True)
        from picarpro.web.app import create_app
        application = create_app(clean_state)
        application.config['TESTING'] = True
        return application

    @pytest.mark.parametrize('path', ['/', '/?portal=1', '/app.js', '/boot.js',
                                     '/style.css', '/theme.js', '/panel-core.js',
                                     '/translate/ru.js', '/translate/en.js'])
    def test_static_open(self, auth_app, path):
        assert auth_app.test_client().get(path).status_code == 200

    def test_api_still_protected(self, auth_app):
        client = auth_app.test_client()
        assert client.get('/api/status').status_code == 401
        assert client.post('/cmd/move', json={'dir': 'forward'}).status_code == 401

    def test_translate_serves_only_dicts(self, auth_app):
        client = auth_app.test_client()
        assert client.get('/translate/nope.txt').status_code == 404
        assert client.get('/translate/../app.js').status_code in (404, 308, 301)

    def test_is_public_path(self):
        import picarpro.web.auth as auth_mod
        for p in ['/boot.js', '/theme.js', '/panel-core.js', '/translate/ru.js',
                  '/', '/app.js', '/style.css', '/docs/index.html']:
            assert auth_mod.is_public_path(p), p
        for p in ['/api/status', '/cmd/move', '/api/update/info', '/docs',
                  '/translateX', '/translate', '/app.js.bak']:
            assert not auth_mod.is_public_path(p), p


class TestQuickButtons:
    def test_buttons_in_quickbar(self, client):
        html = text(client, '/')
        quick = html[html.index('id="drive-quickbar"'):]
        for i, key in (('fs-led-rainbow', 'q_rainbow_title'), ('fs-yolo', 'q_yolo_title')):
            m = re.search(r'<button class="quick-btn off" id="%s"[^>]*data-i18n-title="%s"' % (i, key), quick)
            assert m, 'нет кнопки #%s с переводимой подписью %s' % (i, key)
            assert 'type="button"' in m.group(0)

    def test_app_js_toggles(self, client):
        js = text(client, '/app.js')
        # повторный тап по активной кнопке выключает режим
        assert "setLedMode(currentLedMode === 'rainbow' ? 'off' : 'rainbow')" in js
        assert "setCvMode(currentCvMode === 'yoloSeg' ? 'none' : 'yoloSeg')" in js
        # карточка и быстрая кнопка следуют одному состоянию, его подтверждает сервер
        assert 'function syncLedUI()' in js and 'function syncCvUI()' in js
        assert "currentLedMode = d.led_mode" in js and "currentCvMode = d.cv_mode" in js
        assert "setQuickOn('fs-led-rainbow', currentLedMode === 'rainbow')" in js
        assert "setQuickOn('fs-yolo', currentCvMode === 'yoloSeg')" in js

    def test_led_rainbow_command(self, clean_state):
        """Та команда, которую шлёт кнопка «Радуга» (и повторный тап)."""
        assert clean_state.led_mode == 'off'
        r = call(clean_state, 'led', {'mode': 'rainbow', 'color': [255, 0, 0]})
        assert r['ok'] is True and clean_state.led_mode == 'rainbow'
        r = call(clean_state, 'led', {'mode': 'off', 'color': [255, 0, 0]})
        assert r['ok'] is True and clean_state.led_mode == 'off'

    def test_yolo_command(self, clean_state):
        """Кнопка «YOLO» включает YOLO Маску — единственный оставшийся YOLO-режим."""
        r = call(clean_state, 'cv_mode', {'mode': 'yoloSeg'})
        assert r['ok'] is True
        assert clean_state.camera.cv_thread.cv_mode == 'yoloSeg'
        r = call(clean_state, 'cv_mode', {'mode': 'none'})
        assert r['ok'] is True
        assert clean_state.camera.cv_thread.cv_mode == 'none'
        r = call(clean_state, 'cv_mode', {'mode': 'yoloDetect'})
        assert r['ok'] is False          # рамки без масок удалены ещё в v1.6.10


class TestI18n:
    KEYS = NEW_KEYS

    def test_keys_in_both(self, client):
        ru = text(client, '/translate/ru.js')
        en = text(client, '/translate/en.js')
        for k in self.KEYS:
            assert re.search(r'^\s+%s: \'.+\',$' % k, ru, re.M), 'нет RU-ключа ' + k
            assert re.search(r'^\s+%s: \'.+\',$' % k, en, re.M), 'нет EN-ключа ' + k

    def test_markup_keys_translated(self, client):
        html, ru, en = (text(client, p) for p in ('/', '/translate/ru.js', '/translate/en.js'))
        for key in set(re.findall(r'data-i18n(?:-title|-aria)?="([^"]+)"', html)):
            assert re.search(r'\b%s:' % key, ru), 'data-i18n ключ без RU-перевода: ' + key
            assert re.search(r'\b%s:' % key, en), 'data-i18n ключ без EN-перевода: ' + key

    def test_texts_name_system_steps(self, client):
        """Подсказки называют реальные пункты системного окна."""
        ru = text(client, '/translate/ru.js')
        en = text(client, '/translate/en.js')
        assert 'Игнорировать и открыть браузер' in ru and 'Использовать эту сеть' in ru
        assert 'Continue anyway via browser' in en and 'Use this network as is' in en
        assert 'Safari' in ru and 'Safari' in en
        assert '{s}' in ru and '{s}' in en        # адрес в тост «скопировано»


class TestRotatedLayoutAndBanner:
    def test_css(self, client):
        css = text(client, '/style.css')
        # тач-устройство в портретном окне: раскладка повёрнута на 90°
        assert '@media (orientation: portrait) and (pointer: coarse)' in css
        assert re.search(r'html\.drive-boot #drive-overlay,body\.drive-mode #drive-overlay\{[^}]*rotate\(90deg\)', css, re.S)
        assert re.search(r'html\.drive-boot #drive-overlay,body\.drive-mode #drive-overlay\{[^}]*var\(--portal-reserve,0px\)', css, re.S)
        assert 'html.portal-ui{--portal-reserve:150px}' in css     # до запуска app.js
        # жест пальцем не должен прокручивать страницу или начинать обновление
        assert re.search(r'#drive-overlay\{[^}]*touch-action:none\}', css)
        assert re.search(r'#portal-banner\{[^}]*touch-action:none\}', css)
        # «запас прокрутки» включён только в режиме управления
        assert re.search(r'html\.drive-boot #scroll-guard,body\.drive-mode #scroll-guard\{display:block', css)

    def test_app_js(self, client):
        js = text(client, '/app.js')
        assert 'PanelCore.hasPortalMark(location.search)' in js
        assert 'PanelCore.portalKind(navigator.userAgent, isCoarsePointer())' in js
        assert 'PanelCore.openInBrowserUrl(' in js and 'PanelCore.withPortalMark(' in js
        assert 'PanelCore.rotateStick(' in js and 'function stickRotated(' in js
        # выход из режима запоминается на сессию окна, отказ autoDrive не трогаем
        assert "sessionStorage.setItem('picarpro_portal_drive', '0')" in js
        assert "sessionStorage.getItem('picarpro_portal_drive') === '0'" in js
        # «запас прокрутки»: страница прокручена от верха всё время режима
        assert 'window.scrollTo(0, DRIVE_SCROLL_Y)' in js
        # в настоящем браузере метку убираем из адреса
        assert "history.replaceState(null, '', location.pathname)" in js

    def test_banner_markup(self, client):
        html = text(client, '/')
        # кнопка — ссылка: только навигацию по <a> системное окно Android
        # перехватывает и предлагает открыть браузер
        assert re.search(r'<a class="portal-open" id="portal-open" href="#" role="button">', html)
        assert '<button class="portal-open"' not in html
        for i in ('portal-banner', 'portal-hint', 'portal-manual', 'portal-addr',
                  'portal-copy', 'portal-close', 'scroll-guard'):
            assert 'id="%s"' % i in html, 'нет #%s' % i
        # отказ пользователя (✕) скрывает плашку — кнопка с переводимой подписью
        m = re.search(r'<button class="portal-close" id="portal-close"[^>]*data-i18n-title="portal_close"', html)
        assert m, 'у ✕ нет переводимой подписи'
