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


def free_port():
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


def recorded_service():
    """Build the lookup service with recorded answers and return the path of the program."""
    output = subprocess.run(BUILD_SERVICE, cwd=WEB.parent, check=True, stdout=subprocess.PIPE, encoding="utf-8").stdout
    return next(path for path in (json.loads(line).get("executable") for line in output.splitlines()) if path)


def wait_until_open(port, server):
    for _ in range(100):
        with socket.socket() as probe:
            if probe.connect_ex(("127.0.0.1", port)) == 0:
                return
        if server.poll() is not None:
            break
        time.sleep(0.1)
    sys.exit("A server did not start. Build the app first: npm --prefix web run build")


def main():
    node = shutil.which("node") or sys.exit("Node.js is needed to serve the built app.")
    service_program = recorded_service()
    port, service_port = free_port(), free_port()
    env = {**os.environ, "CLASSIVAR_E2E_URL": f"http://127.0.0.1:{port}",
           "CLASSIVAR_API_PORT": str(service_port), "CLASSIVAR_RECORDED": str(RECORDED)}
    vite = [node, "node_modules/vite/bin/vite.js", "preview"]
    service = subprocess.Popen([service_program], env=env)
    server = subprocess.Popen([*vite, "--host", "127.0.0.1", "--port", str(port), "--strictPort", *sys.argv[1:]],
                              cwd=WEB, env=env)
    try:
        wait_until_open(service_port, service)
        wait_until_open(port, server)
        runs = {name: subprocess.Popen([sys.executable, "-B", HERE / name], env=env) for name in TESTS}
        failed = [name for name, run in runs.items() if run.wait() != 0]
    finally:
        for process in (server, service):
            process.terminate()
            process.wait(timeout=10)
    sys.exit(f"Failed: {', '.join(failed)}" if failed else 0)


if __name__ == "__main__":
    main()
