"""Serve the built app (web/dist) and run the offline browser tests side by side.

Needs Python Playwright. Uses Microsoft Edge; set CLASSIVAR_E2E_CHANNEL to an empty
value to use Playwright's own Chromium. Lookups are answered by the tests.
Extra arguments go to `vite preview`, for example --outDir <folder>.
"""

import os
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1]
TESTS = ["browser_test.py", "offline_test.py", "workbench_test.py"]


def free_port():
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


def wait_until_open(port, server):
    for _ in range(100):
        with socket.socket() as probe:
            if probe.connect_ex(("127.0.0.1", port)) == 0:
                return
        if server.poll() is not None:
            break
        time.sleep(0.1)
    sys.exit("The preview server did not start. Build the app first: npm --prefix web run build")


def main():
    node = shutil.which("node") or sys.exit("Node.js is needed to serve the built app.")
    port = free_port()
    vite = [node, "node_modules/vite/bin/vite.js", "preview"]
    server = subprocess.Popen([*vite, "--host", "127.0.0.1", "--port", str(port), "--strictPort", *sys.argv[1:]], cwd=WEB)
    try:
        wait_until_open(port, server)
        env = {**os.environ, "CLASSIVAR_E2E_URL": f"http://127.0.0.1:{port}"}
        runs = {name: subprocess.Popen([sys.executable, "-B", HERE / name], env=env) for name in TESTS}
        failed = [name for name, run in runs.items() if run.wait() != 0]
    finally:
        server.terminate()
        server.wait(timeout=10)
    sys.exit(f"Failed: {', '.join(failed)}" if failed else 0)


if __name__ == "__main__":
    main()
