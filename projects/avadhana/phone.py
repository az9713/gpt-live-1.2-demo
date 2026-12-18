"""Configure a dedicated Tailscale Serve listener for the current device owner."""

import hashlib
import json
from pathlib import Path
import re
import subprocess

CONFIG = Path(__file__).resolve().with_name(".phone.json")
INTERNAL = 8797
EXTERNAL = 9543


def digest(login):
    return hashlib.sha256(login.encode("utf-8")).hexdigest()


def read_config():
    if not CONFIG.is_file():
        return None
    cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
    if not re.fullmatch(r"[a-z0-9.-]+\.ts\.net:" + str(EXTERNAL), cfg["host"]):
        raise ValueError("Invalid Tailscale hostname")
    if not re.fullmatch(r"[0-9a-f]{64}", cfg["owner"]):
        raise ValueError("Invalid device owner")
    return cfg


if __name__ == "__main__":
    status = json.loads(subprocess.check_output(["tailscale", "status", "--json"]))
    node = status["Self"]
    login = status["User"][str(node["UserID"])]["LoginName"]
    if not login or status["BackendState"] != "Running" or node.get("Tags"):
        raise SystemExit("Connect Tailscale using your personal account first.")
    host = node["DNSName"].rstrip(".").lower() + ":" + str(EXTERNAL)
    CONFIG.write_text(
        json.dumps({"host": host, "owner": digest(login)}), encoding="utf-8"
    )
    print("https://" + read_config()["host"] + "/")
