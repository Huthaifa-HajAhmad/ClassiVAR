"""Record the public answers that the browser test of the lookup service uses.

Contacts the live services. Run it by hand, and read the differences before a commit:
    python scripts/record_lookups.py
Only public identifiers of one published variant are sent (RYR1 c.7354C>T).
The requests are the ones `classivar-sources` makes; `src/recorded.rs` reads the files.
"""

import csv
import io
import json
from pathlib import Path
import re
import urllib.parse
import urllib.request

FOLDER = Path("crates/classivar-sources/tests/recorded")
GNOMAD_SOURCE = Path("crates/classivar-sources/src/gnomad.rs")
GENE = "RYR1"
REGISTRY = "https://reg.clinicalgenome.org/allele?hgvs=NM_000540.3:c.7354C>T"
CLINGEN = "https://search.clinicalgenome.org/kb/gene-validity/download"
CSPEC = "https://cspec.genome.network/cspec"
GNOMAD = "https://gnomad.broadinstitute.org/api"
REQUESTS = {
    "registry": REGISTRY,
    "clingen": CLINGEN,
    "clinvar": "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi"
               "?db=clinvar&rettype=vcv&is_variationid=&id=65979&tool=ClassiVAR",
    "g2p": f"https://www.ebi.ac.uk/gene2phenotype/api/gene/{GENE}/summary/",
    "panelapp-uk": f"https://panelapp.genomicsengland.co.uk/api/v1/genes/?entity_name={GENE}&format=json",
    "panelapp-au": f"https://panelapp-aus.org/api/v1/genes/?entity_name={GENE}&format=json",
    "cspec-gene": f"{CSPEC}/Gene/id/{GENE}?types=SequenceVariantInterpretation&detail=med",
    "protvar": "https://www.ebi.ac.uk/ProtVar/api/mapping?q=19-38500636-C-T&assembly=GRCh38",
    "vep": "https://rest.ensembl.org/vep/human/region/19:38500636-38500636:1/T"
           "?mane=1&canonical=1&REVEL=1&SpliceAI=1",
}


def fetch(request, sent=None):
    headers = {"User-Agent": "ClassiVAR test recorder", "Accept": "application/json, text/csv, application/xml"}
    if sent:
        headers["Content-Type"] = "application/json"
    address = urllib.parse.quote(request, safe=":/?&=")
    call = urllib.request.Request(address, data=sent and sent.encode(), headers=headers)
    with urllib.request.urlopen(call, timeout=60) as answer:
        return answer.status, answer.read().decode("utf-8")


def only_gene(text):
    """Keep the head of ClinGen's file and the rows of one gene. The whole file is about 1 MB."""
    rows = list(csv.reader(io.StringIO(text)))
    head = next(i for i, row in enumerate(rows) if row and row[0] == "GENE SYMBOL") + 2
    kept = io.StringIO()
    csv.writer(kept, quoting=csv.QUOTE_ALL, lineterminator="\n").writerows(
        rows[:head] + [row for row in rows[head:] if row and row[0] == GENE])
    return kept.getvalue()


def record(name, request, sent=None):
    status, body = fetch(request, sent)
    if request == CLINGEN:
        body = only_gene(body)
    recording = {"request": request, "status": status, "body": body}
    if sent:
        recording["sent"] = sent
    text = json.dumps(recording, ensure_ascii=False, indent=1) + "\n"
    (FOLDER / f"{name}.json").write_text(text, encoding="utf-8", newline="\n")
    print(f"{name}: HTTP {status}, {len(text) // 1024} KB")
    return body


def main():
    FOLDER.mkdir(parents=True, exist_ok=True)
    bodies = {name: record(name, request) for name, request in REQUESTS.items()}
    specifications = json.loads(bodies["cspec-gene"])["data"]["ldFor"]["SequenceVariantInterpretation"]
    ids = ",".join(entry["entId"] for entry in specifications)
    record("cspec-documents", f"{CSPEC}/SequenceVariantInterpretation/id?ids={ids}&types=Disease&detail=high")
    query = re.search(r'const QUERY: &str = "(.+)";', GNOMAD_SOURCE.read_text("utf-8"))[1]
    sent = {"query": query, "variables": {"v": "19-38500636-C-T"}}
    record("gnomad", GNOMAD, json.dumps(sent, separators=(",", ":")))


if __name__ == "__main__":
    main()
