"""Prepare a clean Lambda source tree without local databases, tests or virtualenvs."""

import shutil
from pathlib import Path

root = Path(__file__).resolve().parents[1]
target = root / ".sam-src"
if target.is_symlink() or target.resolve() != target:
    raise RuntimeError("Invalid staging directory")
target.mkdir(exist_ok=True)
# Do not let obsolete source files from a prior build enter a package.
for source in target.rglob("*.py"):
    if not source.is_symlink() and source.resolve().is_relative_to(target.resolve()):
        source.unlink()
for folder in ["backend", "examples"]:
    (target / folder).mkdir(exist_ok=True)
for name in ["api", "cloud", "dashboard", "validation", "alerts", "brief", "personal"]:
    shutil.copy(root / "backend" / (name + ".py"), target / "backend")
shutil.copy(root / "intelligence/examples/lambda_integration.py", target / "examples")
shutil.copytree(
    root / "intelligence/src/winter_heart_shield",
    target / "winter_heart_shield",
    dirs_exist_ok=True,
    ignore=shutil.ignore_patterns("__pycache__", "*.pyc"),
)
(target / "requirements.txt").write_text(
    "\n".join(
        (root / folder / "requirements.txt").read_text()
        for folder in ["backend", "intelligence"]
    ),
    encoding="utf8",
)
