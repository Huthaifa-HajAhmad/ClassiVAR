"""Exercise research workflows with the published RYR1 case and real WebAssembly."""
import json
from pathlib import Path
from urllib.parse import urlparse
from browser_test import BASE_URL, assert_no_horizontal_overflow, attach_error_monitors, launch_browser, sync_playwright
from ryr1 import EXPECTED_RULE_STATUS, REAL_RYR1_CASE


def load_example(page):
    page.goto(BASE_URL)
    page.locator("#btn-start-case").wait_for()
    page.set_input_files("#case-file-input", {
        "name": "ryr1.classivar.json", "mimeType": "application/json",
        "buffer": json.dumps(REAL_RYR1_CASE).encode(),
    })
    page.locator("#btn-criteria-suggested").wait_for()


def review(page):
    for mode in ("suggested", "all", "guided"):
        page.click(f"#btn-criteria-{mode}")
        assert_no_horizontal_overflow(page, mode)
    page.emulate_media(media="print")
    assert not page.locator(".interpretation-pane").is_visible()
    assert page.locator(".result-strip").is_visible()
    assert page.locator(".result-strip").get_by_text(EXPECTED_RULE_STATUS).is_visible()
    assert not page.locator("input:visible, select:visible, textarea:visible").count()
    page.emulate_media(media="screen")
    page.click("#step-nav-result")
    page.get_by_text("Shared criteria", exact=False).wait_for()
    assert page.get_by_text("Shared criteria", exact=False).count() == 1
    assert page.get_by_text("Reconstructed", exact=False).count() >= 1
    page.get_by_label("Simulate PS4").select_option("remove")
    page.locator("output").filter(has_text="points").wait_for()
    assert page.locator("#case-undo").is_disabled()
    page.emulate_media(media="print")
    assert page.locator(".print-context").is_visible()
    assert not page.locator(".simulation").is_visible()
    page.emulate_media(media="screen")
    with page.expect_download() as result:
        page.click("#btn-result-save")
    saved = json.loads(result.value.path().read_bytes())
    assert saved["today"] == REAL_RYR1_CASE["today"]
    assert len(saved["records"]) == 2


def recover(page):
    assert page.evaluate("localStorage.getItem('classivar-recovery')") is None
    page.click("#keep-copy")
    page.reload()
    page.click("#restore-copy")
    page.click("#step-nav-result")
    page.get_by_text("Shared criteria", exact=False).wait_for()
    page.click("#delete-copy")
    assert page.evaluate("localStorage.getItem('classivar-recovery')") is None
    for width, height in [(1240, 900), (960, 600), (390, 844)]:
        page.set_viewport_size({"width": width, "height": height})
        if not page.locator("#btn-theme-toggle").is_visible():
            page.click("#btn-topbar-menu")
        for theme in range(2):
            assert_no_horizontal_overflow(page, f"timeline {width} theme {theme}")
            page.click("#btn-theme-toggle")
    # A press on the page beside the open menu closes it.
    page.locator(".page-head").click(position={"x": 5, "y": 5})
    assert not page.locator("#btn-theme-toggle").is_visible()


def switch_rules(page):
    page.click("#step-nav-criteria")
    page.click("#btn-facts-toggle")
    page.locator('[id^="btn-fact-"]').last.click()
    assert page.locator("#case-undo").is_enabled()
    page.click("#btn-toggle-custom-rules")
    rules = Path(__file__).resolve().parents[3] / "rules/acmg-amp-points.toml"
    page.set_input_files("#custom-rules-file", rules)
    page.click("#btn-load-custom-rules")
    page.locator("#btn-reset-rules").wait_for()
    assert page.locator("#case-undo").is_disabled()
    page.click("#btn-reset-rules")
    page.locator("#btn-reset-rules").wait_for(state="detached")


def run():
    origin = f"{urlparse(BASE_URL).scheme}://{urlparse(BASE_URL).netloc}"
    with sync_playwright() as p:
        browser = launch_browser(p, headless=True)
        page = browser.new_page(viewport={"width": 1240, "height": 900})
        page.set_default_timeout(7000)
        errors = []
        calls = []
        attach_error_monitors(page, errors)
        page.on("request", lambda req: calls.append(req.url) if (
            "/api/" in req.url or (req.url.startswith("http") and not req.url.startswith(origin))
        ) else None)
        load_example(page)
        review(page)
        recover(page)
        switch_rules(page)
        assert not calls, f"Unexpected network requests: {calls}"
        assert not errors, errors
        browser.close()
    print("Mode switching, report history, simulation, print and recovery passed")


if __name__ == "__main__":
    run()
