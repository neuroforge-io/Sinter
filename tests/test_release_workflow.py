"""Execute the actual workflow plan without GitHub access or release writes."""

from __future__ import annotations

import os
import runpy
import subprocess
import sys
from pathlib import Path

import pytest

import sinter

ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize(
    ("version", "lookup_status", "publish", "calls"),
    [
        ("0.5.4rc2.dev0", 1, "false", 0),
        ("0.5.4rc1", 1, "false", 0),
        ("0.5.4.dev1", 1, "false", 0),
        ("0.5.4a1", 1, "false", 0),
        ("0.5.4b1", 1, "false", 0),
        ("0.5.4.post1", 1, "false", 0),
        ("0.5.4+local", 1, "false", 0),
        ("0.5.4\n", 1, "false", 0),
        ("0.5.4", 1, "true", 1),
        ("0.5.4", 0, "false", 1),
    ],
)
def test_actual_release_plan_skips_unqualified_versions(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    version: str,
    lookup_status: int,
    publish: str,
    calls: int,
) -> None:
    workflow = (ROOT / ".github/workflows/release.yml").read_text(encoding="utf-8")
    plan = workflow.split("  quality:\n", 1)[0]
    command = plan.split("        run: ", 1)[1].strip()
    assert command.split() == ["python", "tools/release_plan.py"]
    output = tmp_path / "output"
    output.write_text("existing=value\n", encoding="utf-8")
    monkeypatch.setenv("GITHUB_OUTPUT", str(output))
    monkeypatch.setenv("GITHUB_REPOSITORY", "neuroforge-io/Sinter")
    monkeypatch.setattr(sinter, "__version__", version)
    monkeypatch.setattr(sys, "path", list(sys.path))
    actual_calls = []

    def lookup(command: list[str], **kwargs: object) -> subprocess.CompletedProcess:
        actual_calls.append(command)
        assert kwargs == {
            "stdout": subprocess.DEVNULL,
            "stderr": subprocess.PIPE,
            "check": False,
            "timeout": 30,
        }
        return subprocess.CompletedProcess(command, lookup_status, stderr=b"release not found")

    monkeypatch.setattr(subprocess, "run", lookup)
    runpy.run_path(str(ROOT / command.split()[1]), run_name="__main__")
    assert output.read_text(encoding="utf-8") == (
        f"existing=value\ntag=v{version}\npublish={publish}\n"
    )
    assert len(actual_calls) == calls
    if calls:
        assert actual_calls == [
            ["gh", "release", "view", f"v{version}", "--repo", "neuroforge-io/Sinter"]
        ]


def test_source_plan_reads_its_checkout_without_a_shell(tmp_path: Path) -> None:
    checkout = tmp_path / "checkout"
    script = checkout / "tools/release_plan.py"
    script.parent.mkdir(parents=True)
    script.write_bytes((ROOT / "tools/release_plan.py").read_bytes())
    package = checkout / "src/sinter"
    package.mkdir(parents=True)
    (package / "__init__.py").write_text(
        "__version__ = '0.5.4rc3.dev0'\n", encoding="utf-8"
    )
    elsewhere = tmp_path / "elsewhere"
    alternate = elsewhere / "sinter"
    alternate.mkdir(parents=True)
    (alternate / "__init__.py").write_text(
        "__version__ = '99.99.99'\n", encoding="utf-8"
    )
    output = tmp_path / "output"
    result = subprocess.run(
        [sys.executable, str(script)],
        cwd=elsewhere,
        env={
            **os.environ,
            "PATH": str(tmp_path / "no-shell-or-gh"),
            "PYTHONPATH": str(elsewhere),
            "GITHUB_OUTPUT": str(output),
            "GITHUB_REPOSITORY": "neuroforge-io/Sinter",
        },
        capture_output=True,
        text=True,
        timeout=10,
        check=False,
    )
    assert result.returncode == 0, result.stderr
    assert output.read_text(encoding="utf-8") == (
        "tag=v0.5.4rc3.dev0\npublish=false\n"
    )

def test_uncertain_lookup_stops_publication(monkeypatch):
    from tools import release_plan

    def offline(command, **kwargs):
        return subprocess.CompletedProcess(command, 1, stderr=b"connection failed")

    monkeypatch.setattr(subprocess, "run", offline)
    with pytest.raises(RuntimeError, match="inconclusive"):
        release_plan.should_publish("1.2.3", "fictional/repo")
