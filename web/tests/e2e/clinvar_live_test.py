"""Opt-in live check using the published BRCA1 c.5266dup example."""
import json
from browser_test import BASE_URL, assert_no_horizontal_overflow, launch_browser, sync_playwright


def import_submission(page):
    page.goto(BASE_URL)
    page.fill("#start-variant-input", "NM_007294.4(BRCA1):c.5266dup")
    page.click("#btn-start-case")
    page.click("#step-nav-evidence")
    page.click("#btn-show-clinvar-lookup")
    page.fill("#clinvar-id-input", "17677")
    with page.expect_response("**/api/v1/clinvar") as lookup:
        page.click("#btn-lookup-clinvar")
    response = lookup.value
    assert response.ok and response.headers["cache-control"] == "no-store"
    rows = [entry["submission"] for entry in response.json()["data"]]
    sub = next(row for row in rows if row["class"] and row["pubmed_ids"]
               and row["stated_criteria"] and 0 < len(row["narrative"]) <= 2000)
    accession = sub["accession"]
    page.fill("#clinvar-filter-search", accession)
    page.click(f"#btn-expand-scv-{accession}")
    checkbox = page.locator(f'input[type="checkbox"][aria-label*="{accession}"]')
    checkbox.check()
    assert page.locator("#btn-import-clinvar-selected").is_enabled()
    page.click("#btn-import-clinvar-selected")
    page.locator("#btn-record-provenance-0").wait_for()
    assert checkbox.is_disabled()
    page.set_viewport_size({"width": 390, "height": 844})
    assert_no_horizontal_overflow(page, "ClinVar submission")
    return sub


def save(page):
    with page.expect_download() as download:
        page.click("#btn-save-case")
    return download.value.path().read_bytes()


def verify(page, sub):
    data = save(page)
    case = json.loads(data)
    assert not case["today"] and len(case["records"]) == 1
    record = case["records"][0]
    assert not record["criteria"]
    for field in ("accession", "pubmed_ids", "narrative", "stated_criteria"):
        assert record["source"][field] == sub[field], field
    page.set_input_files("#case-file-input", {
        "name": "brca1.classivar.json", "mimeType": "application/json", "buffer": data,
    })
    page.get_by_text("Opened brca1.classivar.json.").wait_for()
    page.click("#step-nav-result")
    page.get_by_text("No earlier criteria entered.").wait_for()
    page.locator(".reconstruction summary").click()
    page.locator(".reconstruction select").first.select_option("PS4")
    page.locator(".reconstruction select").last.select_option("strong")
    page.click("#add-prior-0")
    page.get_by_text("Reconstructed", exact=False).wait_for()
    updated = json.loads(save(page))
    assert not updated["today"]
    assert updated["records"][0]["source"] == record["source"]
    assert updated["records"][0]["criteria"][0]["code"] == "PS4"


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = launch_browser(p, headless=True)
        page = browser.new_page()
        page.set_default_timeout(10000)
        verify(page, import_submission(page))
        browser.close()
    print("ClinVar import, duplicate prevention, reopening and separate reconstruction passed")
