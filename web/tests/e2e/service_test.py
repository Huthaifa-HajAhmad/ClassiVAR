"""One RYR1 journey through the real lookup service, with recorded answers of the public sources.

The other browser tests answer lookups themselves. This one finds a difference between
what the Rust service sends and what the browser reads.
"""

from browser_test import BASE_URL, attach_error_monitors, launch_browser, sync_playwright

GENE_SOURCES = {"clingen", "g2p", "panelapp-uk", "panelapp-au", "cspec"}
VARIANT_SOURCES = {"gnomad", "protvar", "vep", "clinvar"}


def provider(response):
    return response.url.split("/api/v1/")[-1]


def check_variant(page):
    """The check of the variant starts every other lookup in the background."""
    answers = {}
    page.on("response", lambda r: answers.update({provider(r): r}) if "/api/v1/" in r.url else None)
    page.goto(BASE_URL)
    page.fill("#start-variant-input", "NM_000540.3(RYR1):c.7354C>T")
    page.click("#btn-start-case")
    page.click("#btn-lookup-registry")
    page.get_by_text("Checked · MANE Select").wait_for()
    expected = GENE_SOURCES | VARIANT_SOURCES | {"registry"}
    for _ in range(100):
        if expected <= answers.keys():
            break
        page.wait_for_timeout(100)
    assert expected <= answers.keys(), f"no answer from {expected - answers.keys()}"
    return {name: answers[name].json() for name in expected}


def check_answers(answers):
    failed = {name: answer for name, answer in answers.items() if not answer["ok"] or not answer["data"]}
    assert not failed, failed
    for name in {"clingen", "g2p", "panelapp-uk", "panelapp-au"}:
        assert all(item["gene_link"]["rating"] for item in answers[name]["data"]), name
    assert all(item["url"].startswith("https://cspec.genome.network/") for item in answers["cspec"]["data"])
    scores = {(name, item["measure"]["tool"]): item["measure"]["value"]
              for name in ("gnomad", "protvar", "vep") for item in answers[name]["data"]
              if item["measure"]["kind"] == "score"}
    assert scores["gnomad", "revel"] == scores["vep", "revel"] == 0.828, scores
    assert scores["protvar", "alphamissense"] == 0.9916, scores
    assert all(item["submission"]["accession"].startswith("SCV") for item in answers["clinvar"]["data"])


def check_screens(page):
    page.click("#btn-next-condition")
    assert page.locator("#gene-symbol-input").input_value() == "RYR1"
    page.get_by_text("RYR1-related minicore myopathy with external ophthalmoplegia").first.wait_for()
    page.click("#btn-next-evidence")
    gnomad = page.locator("#lookup-card-gnomad")
    gnomad.get_by_text("AF 6.843e-7", exact=True).wait_for()
    assert page.get_by_text("0.828").count() == 0, "scores stay hidden until a tool is chosen"
    page.select_option("#prediction-tool-select", "revel")
    page.click("#btn-use-prediction-tool")
    gnomad.get_by_text("PP3 Moderate", exact=True).wait_for()
    assert page.get_by_text("PP3 Strong", exact=True).count() == 0, "AlphaMissense was not chosen"
    assert page.get_by_text("No class yet").first.is_visible(), "a lookup never counts a criterion"


def check_worksheet(page):
    """The worksheet takes gnomAD's highest continental group: 1 of 75,032 alleles, not 1 of 1.6 million."""
    page.click("#step-nav-criteria")
    page.click("#btn-group-population")
    page.click("#btn-helper-pop-use-found")
    assert float(page.locator("#helper-pop-af").input_value()) == 1 / 75032
    assert page.locator("#helper-pop-alleles").input_value() == "75032"
    assert not page.locator("#helper-pop-absent").is_checked()
    assert page.get_by_text("No class yet").first.is_visible(), "copying a value never counts a criterion"


def check_missing_answer(page):
    """A request the service cannot answer must read as a failure, never as "nothing found"."""
    page.click("#step-nav-variant")
    page.fill("#variant-input", "CA003404")
    with page.expect_response("**/api/v1/registry") as answer:
        page.click("#btn-lookup-registry")
    assert answer.value.status == 502
    assert "no recorded answer" in answer.value.json()["message"]
    page.get_by_text("Lookup failed — results could not be retrieved.").wait_for()
    assert page.get_by_text("no matching allele").count() == 0


def run():
    errors = []
    with sync_playwright() as p:
        browser = launch_browser(p)
        page = browser.new_page(viewport={"width": 1240, "height": 900})
        page.set_default_timeout(8000)
        attach_error_monitors(page, errors)
        check_answers(check_variant(page))
        check_screens(page)
        check_worksheet(page)
        assert not errors, errors
        check_missing_answer(page)
        browser.close()
    unexpected = [error for error in errors if "502 (Bad Gateway)" not in error]
    assert not unexpected, unexpected
    print("Lookup service passed in the browser with recorded answers")


if __name__ == "__main__":
    run()
