"""Select automatic stable releases using a read-only GitHub CLI lookup."""

from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))


def should_publish(version: str, repository: str) -> bool:
    """Keep development and scoped preview versions out of automatic releases."""
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        print(
            "Development and scoped rc versions require deliberate qualification; "
            "automatic release skipped."
        )
        return False
    result = subprocess.run(
        ["gh", "release", "view", f"v{version}", "--repo", repository],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        check=False,
        timeout=30,
    )
    if result.returncode == 0:
        return False
    if result.returncode == 1 and result.stderr.strip() == b"release not found":
        return True
    raise RuntimeError("Release lookup was inconclusive. Automatic publication stopped.")


def main() -> None:
    """Append the version and publication decision to the Actions output file."""
    from sinter import __version__

    publish = should_publish(__version__, os.environ["GITHUB_REPOSITORY"])
    with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as output:
        output.write(f"tag=v{__version__}\npublish={str(publish).lower()}\n")


if __name__ == "__main__":
    main()
