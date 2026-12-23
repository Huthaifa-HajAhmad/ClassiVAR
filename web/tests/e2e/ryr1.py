from pathlib import Path
import re

_RULES_TOML = (Path(__file__).resolve().parents[3] / "rules" / "acmg-amp-points.toml").read_text(encoding="utf-8")
_VERSION_MATCH = re.search(r'^version\s*=\s*"([^"]+)"', _RULES_TOML, re.MULTILINE)
assert _VERSION_MATCH, "Could not read rule version from rules/acmg-amp-points.toml"
RULE_VERSION = _VERSION_MATCH.group(1)
EXPECTED_RULE_STATUS = f"UNVERIFIED rules v{RULE_VERSION}"

REAL_RYR1_CASE = {
    "format": 2,
    "app_version": "1.0.0",
    "saved_on": "2026-12-14",
    "rule_set": {"id": "acmg-amp-points", "version": RULE_VERSION},
    "variant": "NM_000540.3(RYR1):c.7354C>T",
    "gene": "RYR1",
    "gene_decision": "established",
    "identity": {
        "allele_id": "CA024770",
        "grch38": "NC_000019.10:g.38500636C>T",
        "grch37": "NC_000019.9:g.38991276C>T",
        "mane_select": "NM_000540.3:c.7354C>T",
        "coding": [],
        "protein": "NP_000531.2:p.Arg2452Trp",
        "gene": "RYR1",
        "clinvar_variation": 65979,
        "dbsnp": 118192124,
        "checked_with": "ClinGen Allele Registry",
        "checked_on": "2026-12-14",
    },
    "condition": {
        "name": "RYR1-related myopathy",
        "mondo": "MONDO:0100150",
        "inheritance": "unknown",
    },
    "today": [
        {"code": "PP3", "strength": "supporting"},
        {"code": "PS3", "strength": "moderate"},
        {"code": "PM2", "strength": "supporting"},
        {"code": "PS4", "strength": "strong"},
        {"code": "PP1", "strength": "strong"},
    ],
    "records": [
        {
            "label": "ClinGen Malignant Hyperthermia Susceptibility VCEP",
            "year": 2023,
            "class": "likely_pathogenic",
            "condition": {
                "name": "malignant hyperthermia, susceptibility to, 1",
                "mondo": "MONDO:0007783",
                "inheritance": "unknown",
            },
            "criteria": [
                {"code": "PP1", "strength": "moderate"},
                {"code": "PM1", "strength": "moderate"},
                {"code": "PS4", "strength": "moderate"},
                {"code": "PS3", "strength": "moderate"},
            ],
        },
        {
            "label": "ClinGen Congenital Myopathies VCEP",
            "year": 2026,
            "class": "pathogenic",
            "condition": {
                "name": "RYR1-related myopathy",
                "mondo": "MONDO:0100150",
                "inheritance": "unknown",
            },
            "criteria": [
                {"code": "PP3", "strength": "supporting"},
                {"code": "PS3", "strength": "moderate"},
                {"code": "PM2", "strength": "supporting"},
                {"code": "PS4", "strength": "strong"},
                {"code": "PP1", "strength": "strong"},
            ],
        },
    ],
    "review": {
        "decisions": {},
        "observations": [
            {
                "source": "ClinGen Congenital Myopathies VCEP",
                "finding": "Classified Pathogenic for RYR1-related myopathy (MONDO:0100150).",
                "reason": "Published expert-panel review",
                "origin": "documented",
                "verified": True,
                "codes": ["PP1", "PM2", "PP3", "PS3", "PS4"],
                "report": 1,
            }
        ],
        "facts": {},
    },
}
