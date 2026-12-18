"""Opt-in check of the public Harpair deployment using only synthetic inputs."""
from pathlib import Path

from playwright.sync_api import sync_playwright

from regression import exercise

SITE = 'https://alvarovalles.github.io/harpair/'
EXPECTED = (Path(__file__).resolve().parents[1] / 'Harpair.html').read_bytes()


def verify(browser, lang):
    context = browser.new_context(locale='es-ES' if lang == 'es' else 'en-US',
                                  service_workers='block')
    requests, failures = [], []

    def navigate(route):
        request = route.request
        requests.append((request.method, request.resource_type, request.url))
        if (requests != [('GET', 'document', SITE)] or
                {'cookie', 'authorization'}.intersection(request.all_headers())):
            failures.append('Unexpected or authenticated request')
            route.abort()
            return
        # Reject redirects or an unexpected document before running page scripts.
        response = route.fetch(max_redirects=0)
        if response.status != 200 or response.body() != EXPECTED:
            failures.append('Hosted document differs from the checked-out HTML')
            route.abort()
            return
        route.fulfill(response=response)

    def prevent_socket(socket):
        failures.append('Unexpected WebSocket')
        socket.close()

    context.route('**/*', navigate)
    context.route_web_socket('**/*', prevent_socket)
    page = context.new_page()
    page.on('pageerror', lambda _: failures.append('Browser error'))
    try:
        page.goto(SITE)
        exercise(page, lang)
        page.goto('about:blank')
    finally:
        context.close()
    assert not failures, failures
    assert requests == [('GET', 'document', SITE)]
    print(f'PASS {lang}: public HTML verified, one anonymous GET, no further requests')


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch()
        for language in ('en', 'es'):
            verify(chromium, language)
        chromium.close()
