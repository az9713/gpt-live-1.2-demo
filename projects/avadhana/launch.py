"""Open this local game, starting the server only if necessary."""

import json
from pathlib import Path
import subprocess
import sys
import time
import webbrowser
from urllib.request import urlopen

URL = "http://127.0.0.1:8796/"
ROOT = Path(__file__).resolve().parent


def ready():
    try:
        with urlopen(URL + "status", timeout=1) as response:
            data = json.load(response)
        return data.get("limit") == 6000 and "durations" in data
    except (OSError, ValueError):
        return False


if __name__ == "__main__":
    if not ready():
        process = subprocess.Popen([sys.executable, str(ROOT / "server.py")], cwd=ROOT)
        for _ in range(60):
            time.sleep(0.25)
            if ready():
                break
            if process.poll() is not None:
                sys.exit(
                    "Could not start the game. Check the dependencies and port 8796."
                )
        else:
            process.terminate()
            sys.exit("The server did not start in time.")
        print(
            "Keep this window open while playing. Press Ctrl+C here to stop the server."
        )
        webbrowser.open(URL)
        try:
            process.wait()
        except KeyboardInterrupt:
            process.terminate()
    else:
        webbrowser.open(URL)
