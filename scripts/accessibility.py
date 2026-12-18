"""Optional automated accessibility check using the locally installed axe-core."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--chromium')
parser.add_argument('--screens', action='store_true')
args = parser.parse_args()
axe = (root / '.artifacts/audit/node_modules/axe-core/axe.min.js').read_text(encoding='utf-8')
findings = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=args.chromium)
    for locale, width in [('en-US', 1280), ('es-ES', 1280), ('es-ES', 320), ('en-US', 390)]:
        page = browser.new_page(viewport={'width': width, 'height': 900}, locale=locale, offline=True)
        page.set_content((root / 'Harpair.html').read_text(encoding='utf-8'))
        page.evaluate(axe)
        for screen, selector in [('start', None), ('help', '#guide'), ('results', '#demo'), ('export', '#export')]:
            if selector:
                page.click(selector)
            if args.screens and locale == 'es-ES' and width == 1280 and screen in ('start', 'results'):
                page.mouse.move(1, 1)
                page.screenshot(path=root / f'docs/images/{screen}-es.png', full_page=True)
            if not page.evaluate('document.documentElement.scrollWidth <= innerWidth'):
                findings.append((locale, width, screen, 'horizontal overflow'))
            report = page.evaluate('''async () => {
                const results = await axe.run(document, {runOnly: {type:'tag',
                    values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
                return results.violations.map(v => [v.id, v.nodes.slice(0, 3).map(n => [n.target, n.failureSummary])]);
            }''')
            if report:
                findings.append((locale, width, screen, report))
            if screen in ('help', 'export'):
                page.keyboard.press('Escape')
        page.close()
    browser.close()
for finding in findings:
    print(finding)
if findings:
    raise SystemExit(1)
print('PASS: 16 axe-core scans and viewport width checks across 4 screens')
