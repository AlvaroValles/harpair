"""Reproduce the privacy and navigation regressions against the staged Pages HTML."""
import argparse
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

SITE = 'https://fixture.invalid/harpair/'
INDEX = Path(__file__).resolve().parents[1] / 'dist/pages/index.html'
MARKER = 'private-test-91c3e'


def capture():
    request = {
        'method': 'POST',
        'url': f'https://app.invalid/{MARKER}?token={MARKER}',
        'headers': [{'name': 'Cookie', 'value': MARKER}],
        'postData': {'text': MARKER},
    }
    http = {'request': request, 'response': {'status': 200, 'content': {'text': MARKER}}}
    # Gaps on both ends keep the first request on page two at file position 13.
    entries = [{'request': {'url': 'data:text/plain,' + MARKER}}, *([http] * 18),
               {'request': {'url': 'wss://app.invalid/' + MARKER}}]
    return json.dumps({'log': {'entries': entries}}).encode()


def upload(page, slot, data):
    page.set_input_files('#' + slot + '-file', {
        'name': MARKER + '.json', 'mimeType': 'application/json', 'buffer': data,
    })


def exercise(page, lang):
    expect(page.locator('html')).to_have_attribute('lang', lang)
    expect(page.locator('#lang')).to_have_value(lang)
    expect(page.locator('#demo')).to_have_text('Probar demo' if lang == 'es' else 'Try demo')
    page.click('#demo')
    expect(page.locator('#total')).to_have_text('10')
    page.click('#b8')
    expect(page.locator('#b8')).to_have_attribute('aria-current', 'true')
    expect(page.locator('#b7')).not_to_have_attribute('aria-current', 'true')
    expect(page.locator('.pair-line[aria-current=true]')).to_contain_text('#8')
    page.select_option('#filter', 'variants')
    expect(page.locator('.route')).to_have_count(1)
    page.click('#a4')
    page.check('#rematch')
    expect(page.locator('#detail h2')).to_have_text('R04')
    expect(page.locator('#detail .evidence')).to_contain_text('#4')
    page.uncheck('#rematch')
    page.check('#rematch')
    expect(page.locator('#detail h2')).to_have_text('R04')
    expect(page.locator('#total')).to_have_text('11')
    alternate = 'es' if lang == 'en' else 'en'
    page.select_option('#lang', alternate)
    expect(page.locator('html')).to_have_attribute('lang', alternate)
    expect(page.locator('#results h1')).to_have_text('Comparación' if alternate == 'es' else 'Comparison')
    expect(page.locator('#rematch')).to_be_checked()
    expect(page.locator('#total')).to_have_text('11')
    page.uncheck('#rematch')
    expect(page.locator('#total')).to_have_text('10')
    page.click('#b4')
    page.check('#rematch')
    expect(page.locator('#detail h2')).to_have_text('R10')
    page.select_option('#lang', lang)
    page.click('#new')

    upload(page, 'a', capture())
    upload(page, 'b', capture())
    expect(page.locator('#compare')).to_be_enabled()
    # An invalid replacement must invalidate the old slot.
    page.locator('#a').evaluate("""slot => {
        const files = new DataTransfer();
        for (const name of ['one.har', 'two.har']) files.items.add(new File(['{}'], name));
        slot.dispatchEvent(new DragEvent('drop', {dataTransfer: files, bubbles: true, cancelable: true}));
    }""")
    expect(page.locator('#error')).to_be_visible()
    expect(page.locator('#compare')).to_be_disabled()
    upload(page, 'a', capture())
    page.click('#compare')
    expect(page.locator('#skipped')).to_be_visible()
    expect(page.locator('#total')).to_have_text('1')
    expect(page.locator('#detail .evidence')).to_contain_text('#2')
    page.locator('#steps button').last.press('Enter')
    expect(page.locator('#steps button:focus')).to_have_count(1)
    page.locator('#lanes .tile').first.click()
    expect(page.locator('#detail .evidence')).to_contain_text('#13')
    assert MARKER not in page.locator('body').inner_text()

    page.click('.reveal')
    expect(page.locator('.path')).to_have_text('https://app.invalid/' + MARKER)
    page.click('#export')
    expect(page.locator('.path')).to_be_hidden()
    assert MARKER not in page.locator('body').text_content()
    for ext in ['md', 'json']:
        page.select_option('#format', ext)
        with page.expect_download() as job:
            page.click('#download')
        data = job.value.path().read_bytes()
        assert data.decode() == page.locator('textarea').input_value()
        assert MARKER.encode() not in data and b'app.invalid' not in data
        if ext == 'md':
            heading = 'comparación de red' if lang == 'es' else 'network comparison'
            assert heading in data.decode().splitlines()[0]
    report = json.loads(data)
    assert report['version'] == 2
    for side in ['a', 'b']:
        rows = report[side]
        assert len(rows) == 20 and rows[0] is None and rows[-1] is None
        assert rows[12]['status'] == 200
    page.keyboard.press('Escape')
    upload(page, 'report', data)
    expect(page.locator('#source')).to_have_text('Importado' if lang == 'es' else 'Imported')
    expect(page.locator('.reveal')).to_have_count(0)
    expect(page.locator('#skipped')).to_be_visible()
    upload(page, 'report', json.dumps({**report, 'other': MARKER}).encode())
    expect(page.locator('#error')).to_be_visible()
    expect(page.locator('#error')).to_contain_text('informe' if lang == 'es' else 'report')
    expect(page.locator('#results')).to_be_hidden()
    expect(page.locator('textarea')).to_have_value('')
    assert MARKER not in page.locator('body').text_content()
    assert MARKER not in page.evaluate('JSON.stringify([localStorage, sessionStorage, document.cookie])')


def run(browser, lang):
    # Simulate one HTTPS navigation without DNS, a server or a deployed site.
    context = browser.new_context(locale='es-ES' if lang == 'es' else 'en-US',
                                  offline=True, service_workers='block')
    requests, failures = [], []

    def intercept(route):
        req = route.request
        requests.append((req.method, req.resource_type, req.url))
        if requests == [('GET', 'document', SITE)]:
            route.fulfill(content_type='text/html; charset=utf-8', body=INDEX.read_bytes())
        else:
            failures.append('unexpected request')
            route.abort()

    def block_socket(socket):
        failures.append('WebSocket')
        socket.close()

    context.route('**/*', intercept)
    context.route_web_socket('**/*', block_socket)
    context.on('requestfailed', lambda _: failures.append('failed request'))
    page = context.new_page()
    page.on('pageerror', lambda error: failures.append(str(error)))
    page.on('console', lambda msg: failures.append(msg.type) if msg.type == 'error' or MARKER in msg.text else None)
    page.on('websocket', lambda _: failures.append('socket opened'))
    page.goto(SITE)
    exercise(page, lang)
    page.goto('about:blank')  # include any request attempted on page exit
    context.close()
    assert not failures, failures
    assert requests == [('GET', 'document', SITE)]
    print(f'PASS {lang}: one synthetic navigation, no subsequent requests, bilingual UI, '
          'matching, keyboard, mixed captures and export privacy')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chromium', help='Optional path to an installed Chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium)
        for language in ('en', 'es'):
            run(browser, language)
        browser.close()
