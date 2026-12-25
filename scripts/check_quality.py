"""Check generated reports and production Rust code from the workspace root."""

import json
from pathlib import Path
import re
import subprocess
import sys

# Existing files and functions can shrink. Remove each exception when it meets the limit.
FILES = {}
FUNCTIONS = {
    ("case.rs", "check", 50): 53,
    ("view.rs", "new", 50): 63,
    ("view/panels/criterion_row.rs", "criterion_row", 50): 55,
    ("view/panels/focus.rs", "focus_page", 50): 55,
    ("view/panels/focus.rs", "choice_card", 50): 52,
    ("view/panels/identity_card.rs", "identity_card", 50): 57,
    ("view/panels/rail.rs", "timeline_stops", 50): 57,
    ("view/panels/dial/paint.rs", "paint_face", 10): 15,
}


def production_lines(text):
    # Rustfmt puts a top-level closing brace in column one.
    text = re.sub(r"(?ms)^#\[cfg\(test\)\]\s*mod tests \{\n.*?^}\s*\Z", "", text)
    return len(text.splitlines())


def exceeds_limit(path, name, actual, limit):
    return actual > FUNCTIONS.get((path, name, limit), limit)


def same_report(actual, expected):
    return actual.replace(b"\r\n", b"\n") == expected.replace(b"\r\n", b"\n")


def sources():
    for path in sorted(Path("crates").glob("*/src/**/*.rs")):
        if "tests" in path.parts or "ui_tests" in path.parts or path.name == "tests.rs":
            continue
        limit = FILES.get(path.relative_to("crates").as_posix(), 300)
        count = production_lines(path.read_text(encoding="utf-8"))
        if count > limit:
            yield f"{path} has {count} production lines (limit {limit})"


# Each generated file and the example that prints it.
GENERATED = {
    "docs/review/REVIEW-PACKET.md": ["-p", "classivar-core", "--example", "review_packet"],
    "docs/review/BENCHMARK-erepo.md": ["-p", "classivar-core", "--example", "erepo_benchmark"],
    "web/src/generated/engine.ts": ["-p", "classivar-wasm", "--features", "ts", "--example", "ts_types"],
    "web/src/generated/lookup.ts": ["-p", "classivar-api", "--features", "ts", "--example", "lookup_types"],
}


def reports():
    for name, example in GENERATED.items():
        path = Path(name)
        command = ["cargo", "run", "--quiet", "--locked", *example]
        if not same_report(subprocess.check_output(command), path.read_bytes()):
            yield f"{path} is stale. Regenerate it with {' '.join(command)} and review the differences."


def existing_exception(message):
    if (message.get("code") or {}).get("code") not in {"clippy::too_many_lines", "clippy::cognitive_complexity"}:
        return False
    counts = re.search(r"\((\d+)/(\d+)\)", message["message"])
    span = next(s for s in message["spans"] if s["is_primary"])
    name = re.search(r"\bfn (\w+)", span["text"][0]["text"])
    if not name or not counts:
        return False
    path = Path(span["file_name"]).as_posix().split("/src/")[-1]
    return not exceeds_limit(path, name[1], int(counts[1]), int(counts[2]))


def release():
    command = ["cargo", "clippy", "--workspace", "--release", "--locked", "--message-format=json", "--",
               "-W", "warnings", "-W", "clippy::too_many_lines", "-W", "clippy::cognitive_complexity"]
    with subprocess.Popen(command, stdout=subprocess.PIPE, encoding="utf-8") as cargo:
        for line in cargo.stdout:
            event = json.loads(line)
            if event["reason"] != "compiler-message":
                continue
            msg = event["message"]
            if msg["level"] == "error" or (msg["level"] == "warning" and not existing_exception(msg)):
                yield msg["rendered"]
    if cargo.returncode:
        yield "Release Clippy failed."


if __name__ == "__main__":
    checks = {"reports": reports, "sources": sources, "release": release}
    failures = [issue for name in sys.argv[1:] or checks for issue in checks[name]()]
    for failure in failures:
        print(failure, file=sys.stderr)
    sys.exit(bool(failures))
