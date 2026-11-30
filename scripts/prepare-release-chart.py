#!/usr/bin/env python3
"""Bind a chart package to the exact image digests checked by the release job."""
import re
import sys
from pathlib import Path

version, runtime = sys.argv[1:]
if not re.fullmatch(r"\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?", version):
    raise SystemExit("Invalid release version")
if not re.fullmatch(r"sha256:[0-9a-f]{64}", runtime):
    raise SystemExit("Invalid image digest")
chart = Path("deploy/helm/prompts-hub-for-web")
metadata = (chart / "Chart.yaml").read_text()
if f"version: {version}\n" not in metadata or f'appVersion: "{version}"\n' not in metadata:
    raise SystemExit("Chart version does not match release")
path = chart / "values.yaml"
text = path.read_text()
text, first = re.subn(r'(?m)^  digest: ""$', f'  digest: "{runtime}"', text, count=1)
if first != 1:
    raise SystemExit("Chart digest placeholders are missing")
path.write_text(text)
