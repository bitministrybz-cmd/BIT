#!/usr/bin/env python3
"""
validate-cms.py — consistency check between admin/config.yml, assets/content/*.json and the HTML markers.

Run from the repo root:   py scripts/validate-cms.py      (needs: pip install pyyaml)

It catches the three mistakes that silently break a CMS-driven static site:
  1. A field in config.yml that does not exist in its JSON file (editor saves it, nothing reads it).
  2. A JSON key that no CMS field edits (the client cannot change it -> "why is this hard-coded?").
  3. A <!--cms:path--> slot in HTML whose path is missing from the JSON (build leaves old text).
Exit code 1 if any problem is found (so you can run it before every push).
"""
import json, re, sys, pathlib
try:
    import yaml
except ImportError:
    sys.exit("Install PyYAML first:  pip install pyyaml")

ROOT = pathlib.Path(__file__).resolve().parent.parent
cfg = yaml.safe_load((ROOT / "admin" / "config.yml").read_text(encoding="utf8"))
problems = []

def walk(fields, data, trail, edited):
    """Compare config `fields` with the JSON `data` at this level."""
    names = set()
    for f in fields:
        n, w = f["name"], f.get("widget", "string")
        names.add(n)
        path = f"{trail}.{n}" if trail else n
        edited.add(path)
        required = f.get("required", True)
        if not isinstance(data, dict) or n not in data:
            if required and w not in ("boolean",):
                problems.append(f"config field '{path}' has no value in the JSON file")
            continue
        sub = f.get("fields") or ([f["field"]] if "field" in f else None)
        if w == "object" and sub:
            walk(sub, data[n], path, edited)
        elif w == "list" and sub:
            items = data[n] if isinstance(data[n], list) else []
            if "field" in f and "fields" not in f:
                problems.append(f"'{path}' uses single `field:` — use `fields:` (a list) to avoid editor bugs")
            for i, item in enumerate(items[:3]):
                walk(sub, item, f"{path}[{i}]", set())
    if isinstance(data, dict):
        for k in data:
            if k not in names and not trail.endswith("]"):
                problems.append(f"JSON key '{(trail + '.' if trail else '') + k}' is not editable in the CMS")

for col in cfg.get("collections", []):
    for fl in col.get("files", []):
        jf = ROOT / fl["file"]
        if not jf.exists():
            problems.append(f"{fl['file']} listed in config.yml does not exist"); continue
        data = json.loads(jf.read_text(encoding="utf8"))
        walk(fl["fields"], data, "", set())

# HTML slots -> JSON paths
SLOT = re.compile(r"<!--cms:([A-Za-z_]\w*(?:\.[A-Za-z_]\w*|\[\d+\])*)(?:\|\w+)?-->")
page_to_json = {}
build = (ROOT / "scripts" / "build.js").read_text(encoding="utf8")
for m in re.finditer(r"'([\w./-]+\.html)':\s*\{\s*data:\s*'(\w+)'", build):
    page_to_json[m.group(1)] = m.group(2)
for page, dname in page_to_json.items():
    p = ROOT / page
    if not p.exists():
        problems.append(f"build.js lists {page} but the file is missing"); continue
    data = json.loads((ROOT / "assets" / "content" / f"{dname}.json").read_text(encoding="utf8"))
    for m in SLOT.finditer(p.read_text(encoding="utf8")):
        cur = data
        for part in re.sub(r"\[(\d+)\]", r".\1", m.group(1)).split("."):
            try:
                cur = cur[int(part)] if isinstance(cur, list) else cur[part]
            except (KeyError, IndexError, ValueError, TypeError):
                problems.append(f"{page}: slot '{m.group(1)}' not found in {dname}.json"); break

if problems:
    print("PROBLEMS FOUND:")
    for p in sorted(set(problems)): print("  -", p)
    sys.exit(1)
print("CMS config, JSON content and HTML slots are consistent.")
