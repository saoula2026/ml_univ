"""Start the matching local API and dashboard, or fail on occupied ports."""
from __future__ import annotations

import argparse
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import time
import urllib.request


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api-port", type=int, default=8000)
    parser.add_argument("--dashboard-port", type=int, default=5175)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    # Bind both ports before starting anything: never silently reuse a stale service.
    reservations = []
    try:
        for port in (args.api_port, args.dashboard_port):
            sock = socket.socket()
            reservations.append(sock)
            sock.bind(("127.0.0.1", port))
    except OSError:
        parser.exit(1, f"Port {port} is occupied. Stop its existing service or choose --api-port / --dashboard-port.\n")
    finally:
        for sock in reservations:
            sock.close()
    env = {**os.environ, "MLSELECTOR_API_URL": f"http://127.0.0.1:{args.api_port}"}
    processes = []
    def stop(*_):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, stop)
    try:
        processes.append(subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "mlselector.api:app", "--app-dir", "src",
             "--host", "127.0.0.1", "--port", str(args.api_port), "--reload", "--reload-dir", "src/mlselector"],
            cwd=root, env=env, start_new_session=True))
        for _ in range(100):
            if processes[0].poll() is not None:
                raise RuntimeError("API exited before readiness")
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{args.api_port}/openapi.json", timeout=1) as response:
                    import json
                    if "/api/inspect-csv" not in json.load(response)["paths"]:
                        raise RuntimeError("API does not support CSV inspection")
                break
            except OSError:
                time.sleep(.1)
        else:
            raise RuntimeError("API readiness timed out")
        processes.append(subprocess.Popen(
            ["npm", "run", "dev", "--", "--port", str(args.dashboard_port)],
            cwd=root / "src/dashboard", env=env, start_new_session=True))
        print(f"Dashboard: http://127.0.0.1:{args.dashboard_port}", flush=True)
        while all(p.poll() is None for p in processes):
            time.sleep(.3)
        raise RuntimeError("A local service exited; shutting down its companion")
    except KeyboardInterrupt:
        pass
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                os.killpg(process.pid, signal.SIGTERM)
        for process in processes:
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                os.killpg(process.pid, signal.SIGKILL)


if __name__ == "__main__":
    main()
