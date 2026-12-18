"""Offline smoke tests. Requires Python 3.10+ and Playwright with Chromium."""
import argparse
import json
from pathlib import Path
import tempfile

from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
html = root / 'Harpair.html'
images = root / 'docs/images'
artifacts = root / '.artifacts'
artifacts.mkdir(exist_ok=True)
parser = argparse.ArgumentParser()
parser.add_argument('--chromium', help='Path to system Chromium instead of Playwright browser')
parser.add_argument('--memory', action='store_true', help='Inject HTML for managed browsers that block file URLs')
parser.add_argument('--screens', action='store_true', help='Save documentation images and GIF frames')
args = parser.parse_args()


def upload(page, slot, content):
    page.set_input_files('#' + slot + '-file', {
        'name': 'private-marker.json', 'mimeType': 'application/json', 'buffer': content,
    })


def record(browser, folder, status):
    # Exercise the real HAR recorder against a synthesized response, no DNS or server.
    target = folder / f'{status}.har'
    context = browser.new_context(record_har_path=target)
    context.route('**/*', lambda route: route.fulfill(status=status, body='private-marker'))
    page = context.new_page()
    response = page.goto(f'https://fixture.invalid/private-marker?case={status}')
    assert response.status == status
    context.close()
    return target.read_bytes()


def exercise(browser, folder):
    page = browser.new_page(locale='en-US', viewport={'width': 1320, 'height': 850}, offline=True)
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('request', lambda r: errors.append(r.url) if r.url != html.as_uri() else None)
    if args.memory:
        page.set_content(html.read_text(encoding='utf-8'))
    else:
        page.goto(html.as_uri())

    def shot(n, filename=None):
        if args.screens:
            page.mouse.move(1, 1)
            page.screenshot(path=artifacts / f'frame{n}.png')
            if filename:
                page.screenshot(path=images / filename, full_page=True)

    def download(ext):
        page.select_option('#format', ext)
        with page.expect_download() as job:
            page.click('#download')
        assert job.value.suggested_filename == 'harpair-report.' + ext
        return job.value.path().read_bytes()

    expect(page.locator('#compare')).to_be_disabled()
    shot(1, 'start.png')
    page.click('#guide')
    expect(page.get_by_role('dialog')).to_be_visible()
    page.keyboard.press('Escape')
    page.click('#demo')
    expect(page.locator('#finding')).to_contain_text('R07 POST')
    expect(page.locator('#detail')).to_contain_text('1200 ms')
    shot(2, 'comparison.png')
    page.locator('#list .route').nth(1).click()
    expect(page.locator('#detail')).to_contain_text('R04')
    shot(3)
    page.select_option('#filter', 'error')
    expect(page.locator('.route')).to_have_count(1)
    shot(4)
    page.click('#export')
    shot(5)
    for ext in ['md', 'json']:
        report = download(ext)
        expected = (root / ('examples/report.' + ext)).read_text(encoding='utf-8')
        assert report.decode() == expected
    shot(6)
    page.keyboard.press('Escape')
    upload(page, 'report', report)
    expect(page.locator('#source')).to_have_text('Imported')
    expect(page.locator('.reveal')).to_have_count(0)
    shot(7)
    for width in [320, 390, 701, 821, 1024, 1440]:
        page.set_viewport_size({'width': width, 'height': 850})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        if width == 390:
            expect(page.locator('.incident .tile.bad')).to_have_count(2)
            if args.screens:
                page.screenshot(path=images / 'mobile.png', full_page=True)

    upload(page, 'report', b'{"note":"private-marker"}')
    expect(page.locator('#error')).to_be_visible()
    expect(page.locator('#results')).to_be_hidden()
    assert page.locator('textarea').input_value() == ''
    upload(page, 'a', b'private-marker')
    expect(page.locator('#error')).to_contain_text('Baseline')
    expect(page.locator('#compare')).to_be_disabled()
    upload(page, 'a', record(browser, folder, 200))
    upload(page, 'b', record(browser, folder, 503))
    page.click('#compare')
    expect(page.locator('#finding')).to_contain_text('R01 GET')
    assert 'private-marker' not in page.locator('body').inner_text()
    page.click('.reveal')
    expect(page.locator('.path')).to_have_text('https://fixture.invalid/private-marker')
    page.click('#export')
    for ext in ['md', 'json']:
        assert b'private-marker' not in download(ext)
    page.keyboard.press('Escape')
    page.click('#new')
    assert 'private-marker' not in page.locator('body').inner_text()

    def many(side):
        entries = [{
            'request': {'method': 'GET', 'url': f'https://test.invalid/{i}?side={side}'},
            'response': {'status': 200}, 'time': 45,
        } for i in range(25)]
        entries.extend([entries[0]] * 11)
        entries.append({**entries[0], 'response': {'status': 503 if side == 'b' else 200}})
        return json.dumps({'log': {'entries': entries}}).encode()

    for exact in [False, True]:
        for side in ['a', 'b']:
            upload(page, side, many(side))
        page.set_checked('#exact', exact)
        page.click('#compare')
        expect(page.locator('#total')).to_have_text('50' if exact else '25')
        if not exact:
            expect(page.locator('.evidence')).to_contain_text('#37')
            page.get_by_label('Previous occurrences').click()
            expect(page.locator('.evidence')).not_to_contain_text('#37')
            page.get_by_label('Previous requests').click()
            page.locator('.tile').first.click()
        page.select_option('#sort', 'id')
        page.get_by_label('Next routes').click()
        page.fill('#search', 'R24')
        expect(page.locator('#detail h2')).to_have_text('R24')
        page.fill('#search', 'R99')
        expect(page.locator('.route')).to_have_count(0)
        page.click('#new')
    assert not errors, errors
    print('PASS: offline UI, both exports, reopen, six widths, input failures, real recorder, local path, pagination, exact mode')


with sync_playwright() as pw, tempfile.TemporaryDirectory(dir=artifacts) as tmp:
    browser = pw.chromium.launch(executable_path=args.chromium)
    print('Chromium', browser.version, 'memory' if args.memory else 'file')
    exercise(browser, Path(tmp))
    browser.close()
