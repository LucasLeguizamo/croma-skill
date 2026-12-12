#!/usr/bin/env python3
"""Costo en créditos de cada endpoint de Croma, leído del OpenAPI oficial.

  croma-cost.py secop rues dian        # tabla filtrada (substring sobre el path)
  croma-cost.py --write client/costs.json   # regenera el mapa que usa el cliente

Regla de Croma: `x-served-from: dataset` = 1 crédito; el resto (live) = 10.
"""
import json, sys, urllib.request

OPENAPI = "https://usecroma.com/openapi.json"

def load():
    with urllib.request.urlopen(OPENAPI, timeout=60) as r:
        return json.load(r)

def costs(spec):
    out = {}
    for path, item in spec["paths"].items():
        op = item.get("post")
        if not op or not path.endswith("/v1"):
            continue
        out[path] = 1 if op.get("x-served-from") == "dataset" else 10
    return dict(sorted(out.items()))

if __name__ == "__main__":
    args = sys.argv[1:]
    table = costs(load())
    if args[:1] == ["--write"]:
        dest = args[1] if len(args) > 1 else "client/costs.json"
        with open(dest, "w") as f:
            json.dump(table, f, indent=0)
        print(f"{len(table)} endpoints → {dest}")
    else:
        for p, c in table.items():
            if not args or any(a in p for a in args):
                print(f"{c:>3}  {'dataset' if c == 1 else 'live   '}  {p}")
