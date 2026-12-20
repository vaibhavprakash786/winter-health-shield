"""Run with Linux CPython 3.13 -I -S -B from the release checkout."""

import json
import os
import platform
import re
import sys
from importlib.metadata import distributions
from pathlib import Path
from unittest.mock import patch


def require(condition, message):
    if not condition:
        raise SystemExit(message)


root = Path(__file__).resolve().parents[1]
artifact = Path(sys.argv[1]).resolve() if len(sys.argv) == 2 else root / ".aws-sam/build/Shield"
require(sys.platform == "linux" and platform.machine() == "x86_64"
        and sys.version_info[:2] == (3, 13), "Expected Linux x86_64 Python 3.13")
require(sys.flags.isolated and sys.flags.no_site, "Use -I -S -B to isolate imports")
require(artifact.is_dir(), "Run SAM build first")
sources = root / "intelligence/src/winter_heart_shield"
files = {p: p.relative_to(sources.parent) for p in sources.rglob("*.py")}
for module in ("api", "cloud", "alerts", "brief", "personal", "validation", "dashboard"):
    path = Path("backend") / (module + ".py")
    files[root / path] = path
for path in ("examples/lambda_integration.py", "src/winter_heart_shield/data/rules.json"):
    files[root / "intelligence" / path] = Path(path.removeprefix("src/"))
for source, relative in files.items():
    require((artifact / relative).read_bytes() == source.read_bytes(), f"Stale {relative}")

native = []
size = 0
for path in artifact.rglob("*"):
    require(not path.is_symlink(), f"Unexpected link {path}")
    if not path.is_file():
        continue
    size += path.stat().st_size
    if path.relative_to(artifact).as_posix() in {"certifi/cacert.pem", "botocore/cacert.pem"}:
        require(b"PRIVATE KEY" not in path.read_bytes(), "Unexpected private key")
        continue
    require(not re.search(r"(?i)(\.(pyd|dll|exe|db|sqlite3?|jpg|jpeg|png|pem|key)$|^\.env|^credentials$)",
                          path.name), f"Review unexpected file {path}")
    if path.suffix == ".so":
        data = path.read_bytes()
        require(data[:6] == b"\x7fELF\x02\x01" and data[18:20] == b"\x3e\x00",
                f"Expected x86-64 ELF {path}")
        versions = [tuple(map(int, v)) for v in re.findall(rb"GLIBC_(\d+)\.(\d+)", data)]
        require(max(versions, default=(0, 0)) <= (2, 34), f"Requires newer glibc {path}")
        native.append(path.name)
require(any("pydantic_core" in n for n in native), "Missing native Pydantic core")
require(size < 250 * 1024**2, "Review unpacked artifact size")
sys.path.insert(0, str(artifact))
os.environ.clear()
os.environ.update(TABLE="fictional", AWS_EC2_METADATA_DISABLED="true")
from backend import cloud
from winter_heart_shield.engine.thresholds import load_rules

load_rules()
with patch.object(cloud.boto3, "resource") as resource:
    result = cloud.handler({"rawPath": "/api/health"}, None)
    require(result["statusCode"] == 200 and json.loads(result["body"]) == {"status": "ok"},
            "Health failed")
    result = cloud.handler({"rawPath": "/api/profile", "requestContext": {}}, None)
    require(result["statusCode"] == 401, "Missing identity accepted")
    resource.return_value.Table.return_value.get_item.assert_not_called()
print(f"{len(files)} sources and rules matched, {size} bytes, native libraries {native}")
print("Health and missing-identity tests passed with mocked DynamoDB")
print(sorted(f"{d.name}=={d.version}" for d in distributions(path=[str(artifact)])))
