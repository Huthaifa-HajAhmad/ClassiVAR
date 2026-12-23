"""Check the built website after disconnecting from the network."""
import json
import os

from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

from browser_test import attach_error_monitors, launch_browser
from ryr1 import EXPECTED_RULE_STATUS, REAL_RYR1_CASE


def run():
    url = os.environ.get("CLASSIVAR_E2E_URL", "http://127.0.0.1:4173")
    origin = f"{urlparse(url).scheme}://{urlparse(url).netloc}"
    with sync_playwright() as playwright:
        browser = launch_browser(playwright, headless=True)
        context = browser.new_context()
        page = context.new_page()
        page.set_default_timeout(8000)
        page.goto(url, wait_until="networkidle")
        page.wait_for_function("() => navigator.serviceWorker.ready.then(r => r.active.state === 'activated')")
        page.close()
        context.set_offline(True)
        page = context.new_page()
        page.set_default_timeout(8000)
        errors = []
        leaked = []
        attach_error_monitors(page, errors)
        page.on("request", lambda req: leaked.append(req.url) if (
            "/api/" in req.url or (req.url.startswith("http") and not req.url.startswith(origin))
        ) else None)
        page.goto(url)
        page.get_by_text(EXPECTED_RULE_STATUS).first.wait_for()
        with page.expect_file_chooser() as chooser:
            page.click("#btn-open-case")
        chooser.value.set_files({
            "name": "ryr1.classivar.json", "mimeType": "application/json",
            "buffer": json.dumps(REAL_RYR1_CASE).encode(),
        })
        page.get_by_text("Opened").wait_for()
        page.click("#step-nav-result")
        page.click("#btn-pic-track")
        page.get_by_text("Total +12 points.").wait_for()
        assert not leaked, f"Unexpected offline requests: {leaked}"
        assert not errors, errors
        urls = page.evaluate("""async () => {
          const cachesByName = await Promise.all((await caches.keys()).map(name => caches.open(name)));
          const requests = (await Promise.all(cachesByName.map(cache => cache.keys()))).flat();
          return requests.map(request => new URL(request.url).pathname);
        }""")
        assert any(path.endswith(".wasm") for path in urls)
        assert all(path.startswith(("/assets/", "/fonts/")) or path == "/index.html" for path in urls)
        browser.close()
    print("Offline browser review passed")


if __name__ == "__main__":
    run()
