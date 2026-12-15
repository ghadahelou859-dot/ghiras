"""Run from the repository root with Python Playwright and system Chromium."""
import shutil
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright


def check(browser, url, width):
    context = browser.new_context(viewport=dict(width=width, height=800))
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(5000)
    page.goto(url)
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    context.set_offline(True)
    page.reload()
    assert page.locator("html").get_attribute("dir") == "rtl"
    for view in ("home", "adhkar", "history", "library", "community", "settings", "admin"):
        page.evaluate("view => go(view)", view)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, view)
    page.evaluate("go('adhkar')")
    page.locator('[onclick^="tap"][onclick$=",1)"]').first.click()
    assert page.evaluate("aggregate().shared === 0 && aggregate().inside === 1")
    page.evaluate("s.share=true; tap('sub',1); manualForm('sub')")
    page.fill('#manual input[name=n]', '23')
    page.click('#manual .primary')
    assert page.evaluate("aggregate().manual === 23 && aggregate().shared === 1")
    page.evaluate("s.share=false; tap('sub',-1)")
    page.reload()
    assert page.evaluate("aggregate()") == dict(inside=1, shared=0, manual=23, days=1)
    page.evaluate("""() => {
      record('sub',shift(today(),-370),true).manual=40
      go('history')
    }""")
    for key, expected in [('day',23), ('month',23), ('year',23), ('all',63)]:
        page.locator(f'''[onclick="period='{key}';render()"]''').click()
        assert page.evaluate("aggregate(inPeriod).manual") == expected
    assert not errors, errors
    context.close()
    print("Passed", width)


with ThreadingHTTPServer(("127.0.0.1", 0), SimpleHTTPRequestHandler) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as runner:
        browser = runner.chromium.launch(executable_path=shutil.which("chromium"))
        for width in (360, 390, 1280):
            check(browser, f"http://127.0.0.1:{server.server_port}/", width)
        browser.close()
    server.shutdown()
