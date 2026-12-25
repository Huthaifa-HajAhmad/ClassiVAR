"""Serve the built app (web/dist) and run the browser tests side by side, without the network.

Needs Python Playwright and Rust. Uses Microsoft Edge; set CLASSIVAR_E2E_CHANNEL to an empty
value to use Playwright's own Chromium. Most tests answer lookups themselves;
`service_test.py` uses the real lookup service, built to read recorded answers.
Extra arguments go to `vite preview`, for example --outDir <folder>.
"""

import json
import os
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1]
TESTS = ["browser_test.py", "offline_test.py", "service_test.py", "workbench_test.py"]
RECORDED = WEB.parent / "crates" / "classivar-sources" / "tests" / "recorded"
BUILD_SERVICE = ["cargo", "build", "--locked", "-p", "classivar-api", "--features", "recorded",
                 "--message-format", "json-render-diagnostics"]


def two_free_ports():
    # Both stay open until both numbers are known, so they cannot be the same.
    with socket.socket() as first, socket.socket() as second:
        for probe in (first, second):
            probe.bind(("127.0.0.1", 0))
        return first.getsockname()[1], second.getsockname()[1]


def recorded_service():
    """Build the lookup service with recorded answers and return the path of the program."""
    output = subprocess.run(BUILD_SERVICE, cwd=WEB.parent, check=True, stdout=subprocess.PIPE, encoding="utf-8").stdout
    messages = [json.loads(line) for line in output.splitlines()]
    return next(m["executable"] for m in messages if m.get("executable") and m["target"]["name"] == "classivar-api")


def wait_until_open(port, server, problem):
    for _ in range(100):
        with socket.socket() as probe:
            if probe.connect_ex(("127.0.0.1", port)) == 0:
                return
        if server.poll() is not None:
            break
        time.sleep(0.1)
    sys.exit(problem)


def stop(process):
    process.terminate()
    try:
        process.wait(timeout=10)
    except subprocess.TimeoutExpired:
        process.kill()


def main():
    node = shutil.which("node") or sys.exit("Node.js is needed to serve the built app.")
    service_program = recorded_service()
    port, service_port = two_free_ports()
    env = {**os.environ, "CLASSIVAR_E2E_URL": f"http://127.0.0.1:{port}",
           "CLASSIVAR_API_PORT": str(service_port), "CLASSIVAR_RECORDED": str(RECORDED)}
    vite = [node, "node_modules/vite/bin/vite.js", "preview"]
    started = []
    try:
        started.append(subprocess.Popen([service_program], env=env))
        started.append(subprocess.Popen(
            [*vite, "--host", "127.0.0.1", "--port", str(port), "--strictPort", *sys.argv[1:]], cwd=WEB, env=env))
        wait_until_open(service_port, started[0], "The lookup service did not start.")
        wait_until_open(port, started[1], "The app did not start. Build it first: npm --prefix web run build")
        runs = {name: subprocess.Popen([sys.executable, "-B", HERE / name], env=env) for name in TESTS}
        failed = [name for name, run in runs.items() if run.wait() != 0]
    finally:
        for process in started:
            stop(process)
    sys.exit(f"Failed: {', '.join(failed)}" if failed else 0)


if __name__ == "__main__":
    main()
