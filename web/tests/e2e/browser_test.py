import json
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

from ryr1 import EXPECTED_RULE_STATUS, REAL_RYR1_CASE

BASE_URL = os.environ.get("CLASSIVAR_E2E_URL", "http://127.0.0.1:5173")
LAUNCH_CHANNEL = os.environ.get("CLASSIVAR_E2E_CHANNEL", "msedge").strip() or None
SHOT_DIR = Path(os.environ.get("CLASSIVAR_SHOT_DIR", tempfile.gettempdir()))
SHOT_DIR.mkdir(parents=True, exist_ok=True)


def launch_browser(p, headless: bool = True):
    if LAUNCH_CHANNEL:
        return p.chromium.launch(channel=LAUNCH_CHANNEL, headless=headless)
    return p.chromium.launch(headless=headless)


def attach_error_monitors(page, errors: list[str]) -> None:
    page.on("pageerror", lambda error: errors.append(f"pageerror: {error}"))
    page.on(
        "console",
        lambda msg: errors.append(f"console: {msg.text}")
        if msg.type == "error" and not msg.location.get("url", "").endswith("/favicon.ico")
        else None,
    )


def assert_no_horizontal_overflow(page, label: str) -> None:
    result = page.evaluate("""() => {
      const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      const frame = document.querySelector('.page-frame');
      const frameOverflow = Boolean(frame && frame.scrollWidth > frame.clientWidth + 1);
      return { docOverflow, frameOverflow };
    }""")
    assert not result["docOverflow"], f"Horizontal overflow detected at {label}"
    assert not result["frameOverflow"], f"Clipped .page-frame overflow detected at {label}"


def review_variant(page) -> None:
    # 1. Start screen (Light)
    page.goto(BASE_URL, wait_until="networkidle")
    assert page.get_by_text(EXPECTED_RULE_STATUS).first.is_visible()
    assert page.get_by_role("heading", name="Classify a variant").is_visible()
    assert_no_horizontal_overflow(page, "start-desktop-light")
    page.screenshot(path=str(SHOT_DIR / "01-start-light.png"), full_page=True)

    # 2. Check single onboarding privacy notice, start new case & verify lookup failure -> retry success
    assert page.get_by_text("Privacy notice:").first.is_visible()
    page.fill("#start-variant-input", "19-38500636-C-T")
    page.click("#btn-start-case")
    assert not page.get_by_text("Privacy notice:").is_visible()
    assert page.get_by_text("No class yet").first.is_visible()

    page.click("#btn-build-GRCh38")
    page.click("#btn-lookup-registry")
    page.get_by_text("Lookup failed — results could not be retrieved.").wait_for()
    assert not page.get_by_text("no matching allele").is_visible()
    assert page.locator("#btn-retry-registry").is_visible()


    page.click("#btn-retry-registry")
    page.get_by_text("Checked · MANE Select").wait_for()
    page.get_by_text("NP_000531.2:p.Arg2452Trp").first.wait_for()
    assert "done" in (page.locator("#step-nav-variant").get_attribute("aria-label") or "")

    page.fill("#variant-input", "CA024770")
    assert not page.get_by_text("Checked · MANE Select").is_visible()
    page.click("#btn-lookup-registry")
    page.get_by_text("Checked · MANE Select").wait_for()
    assert "done" in (page.locator("#step-nav-variant").get_attribute("aria-label") or "")

    # 3. Step 2 Condition & Gene (gene + Curations prefetched automatically from Step 1)
    page.click("#btn-next-condition")
    assert page.locator("#gene-symbol-input").input_value() == "RYR1"
    page.get_by_text("Curations (2)").wait_for()
    page.get_by_text("RYR1-related myopathy").first.wait_for()
    page.fill("#condition-name-input", "RYR1-related myopathy")
    mondo = page.locator("#condition-mondo-input")
    mondo.press_sequentially("MONDO:0100150")
    assert mondo.input_value() == "MONDO:0100150"
    page.click("#btn-gene-link-established")
    page.fill("#condition-name-input", "RYR1-related myopathy ")
    assert page.locator("#btn-gene-link-not_decided").get_attribute("aria-pressed") == "true"
    assert mondo.input_value() == ""
    mondo.fill("MONDO:0100150")
    page.click("#btn-gene-link-established")
    assert "done" in (page.locator("#step-nav-condition").get_attribute("aria-label") or "")

    # 4. Step 3 Evidence (gnomAD v4.1 & ProtVar already prefetched; keep observation without auto-counting!)
    page.click("#btn-next-evidence")
    page.locator("#btn-lookup-action-gnomad-0").wait_for()
    page.click("#btn-lookup-action-gnomad-0")
    assert page.get_by_text("Observations (1)").is_visible()
    assert page.locator("#btn-lookup-action-gnomad-0").get_attribute("aria-disabled") == "true"
    assert page.get_by_text("No class yet").first.is_visible()


def check_withholding(page) -> None:
    # 5. Step 4 Criteria: PVS1 validation + Withheld conflict (PM2 + BA1)
    page.click("#btn-next-criteria")
    page.click("#btn-criteria-all")
    page.click("#btn-review-PVS1")
    page.click("#btn-apply-PVS1")
    page.get_by_text("requires a gene-level answer").wait_for()
    page.select_option("#gene-level-PVS1", "established")
    page.select_option("#guide-PVS1", "nmd")
    page.fill("#reason-PVS1", "Canonical splice disruption")
    page.click("#btn-apply-PVS1")
    page.get_by_text("Reason: Canonical splice disruption").wait_for()

    page.click("#btn-review-BA1")
    page.click("#btn-apply-BA1")
    page.click("#btn-review-PM2")
    page.click("#btn-apply-PM2")
    page.get_by_text("Class withheld").first.wait_for()
    assert_no_horizontal_overflow(page, "criteria-withheld-light")
    page.screenshot(path=str(SHOT_DIR / "02-criteria-withheld-light.png"), full_page=True)

    # 6. ConfirmDialog Escape test on New case with unsaved changes
    page.click("#btn-new-case")
    page.get_by_role("alertdialog").wait_for()
    page.keyboard.press("Escape")
    assert page.get_by_role("alertdialog").count() == 0


def open_and_save(page) -> None:
    # 7. Open real published RYR1 case (discarding via confirm dialog)
    page.click("#btn-open-case")
    page.get_by_role("alertdialog").wait_for()
    with page.expect_file_chooser() as fc_info:
        page.click("#btn-confirm-proceed")
    fc_info.value.set_files({
        "name": "ryr1.classivar.json", "mimeType": "application/json",
        "buffer": json.dumps(REAL_RYR1_CASE).encode(),
    })
    page.get_by_text("Opened").wait_for()
    # The published case was written before cases recorded a rule fingerprint.
    page.get_by_text("Rule fingerprint unknown").wait_for()
    page.click("#step-nav-result")
    page.get_by_text("Different condition (MONDO IDs differ)").wait_for()
    assert page.get_by_text(EXPECTED_RULE_STATUS).first.is_visible()
    page.screenshot(path=str(SHOT_DIR / "03-result-ryr1-light.png"), full_page=True)

    # Test visualization toggles + Save download
    page.click("#btn-pic-column")
    page.click("#btn-pic-track")
    page.get_by_text("Total +12 points.").wait_for()
    with page.expect_download() as dl_info:
        page.click("#btn-result-save")
    dl = dl_info.value
    assert dl.suggested_filename.endswith(".classivar.json")
    saved = json.loads(dl.path().read_text(encoding="utf-8"))
    assert saved["today"] == REAL_RYR1_CASE["today"]
    assert len(saved["records"]) == 2
    with page.expect_file_chooser() as chooser:
        page.click("#btn-open-case")
    chooser.value.set_files({
        "name": dl.suggested_filename, "mimeType": "application/json",
        "buffer": dl.path().read_bytes(),
    })
    page.get_by_text("Opened").wait_for()
    page.click("#step-nav-result")
    page.get_by_text("Total +12 points.").wait_for()


def check_layout(page) -> None:
    # 8. Dark theme + Narrow (960x600) + Mobile (390x844)
    page.click("#btn-theme-toggle")
    assert page.evaluate("() => document.documentElement.dataset.theme") == "dark"
    page.screenshot(path=str(SHOT_DIR / "04-result-ryr1-dark.png"), full_page=True)

    page.set_viewport_size({"width": 960, "height": 600})
    page.click("#step-nav-criteria")
    assert page.locator(".context-bar .rule-pill").is_visible()
    assert_no_horizontal_overflow(page, "narrow-960-dark")
    page.screenshot(path=str(SHOT_DIR / "05-criteria-narrow-dark.png"), full_page=True)

    page.set_viewport_size({"width": 390, "height": 844})
    assert_no_horizontal_overflow(page, "mobile-390-dark")
    page.screenshot(path=str(SHOT_DIR / "06-criteria-mobile-dark.png"), full_page=True)



def gene_link(rating, inheritance, decision=None, disease_id=None):
    return {"gene_link": {"disease_id": disease_id, "inheritance": inheritance, "rating": rating,
                          "support": "high", "suggested_decision": decision}}


def score(tool, value):
    return {"measure": {"kind": "score", "tool": tool, "value": value}, "pmids": []}


LOOKUP_ITEMS = {
    "registry": {"title": "CA024770", "detail": "NM_000540.3:c.7354C>T", "identity": REAL_RYR1_CASE["identity"]},
    "clingen": {"title": "RYR1-related myopathy", "detail": "Definitive · AR · Congenital Myopathies GCEP",
                **gene_link("Definitive", "autosomal_recessive", "established", "MONDO:0100150")},
    "g2p": {"title": "RYR1-related myopathy", "detail": "strong · monoallelic_autosomal · undetermined",
            **gene_link("strong", "autosomal_dominant")},
    "panelapp-uk": {"title": "Congenital myopathy", "detail": "v4.0 · green (high) · MONOALLELIC",
                    **gene_link("green (high)", "autosomal_dominant")},
    "gnomad": {"title": "gnomAD v4.1 exomes", "detail": "1 of 1461264 alleles (AF 6.843e-7), 0 homozygotes",
               "measure": {"kind": "frequency", "value": 6.843e-7}, "pmids": []},
    "protvar": {"title": "AlphaMissense (ProtVar)", "detail": "RYR1 P21817 (Arg2452Trp): 0.9916 (PATHOGENIC)",
                **score("alphamissense", 0.9916)},
    "vep": {"title": "REVEL (Ensembl VEP)", "detail": "RYR1 NM_000540.3: score 0.828", **score("revel", 0.828)},
}


def answer_lookup(route):
    provider = route.request.url.split("/")[-1]
    data = [LOOKUP_ITEMS[provider]] if provider in LOOKUP_ITEMS else []
    route.fulfill(json={"ok": True, "source": provider, "fetched_on": "2026-12-21", "data": data})


def run():
    errors = []
    with sync_playwright() as p:
        browser = launch_browser(p, headless=True)
        page = browser.new_page(viewport={"width": 1240, "height": 900}, accept_downloads=True)
        page.set_default_timeout(8000)
        attach_error_monitors(page, errors)
        page.route("**/api/v1/**", answer_lookup)
        page.route("**/api/v1/registry", lambda route: route.fulfill(
            status=502, json={"ok": False, "message": "Allele Registry upstream timeout."}
        ), times=1)
        review_variant(page)
        check_withholding(page)
        open_and_save(page)
        check_layout(page)
        browser.close()
    unexpected = [e for e in errors if "502 (Bad Gateway)" not in e]
    assert not unexpected, unexpected
    print("Browser checks passed")


if __name__ == "__main__":
    run()
