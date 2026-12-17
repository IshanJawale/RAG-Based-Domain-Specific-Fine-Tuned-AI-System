"""Usage: python rescore_predictions.py <to_finetune dir> > rescore.json

Re-score saved predictions: all 603, the clean subset (not in OLD data/train.jsonl or val.jsonl), and per source."""
import json, sys
from pathlib import Path

FT = Path(sys.argv[1])  # to_finetune dir
sys.path.insert(0, str(FT))
import evaluate_cluster as ec  # noqa: E402

test = ec.load_jsonl(FT / "data/v2/test.jsonl")
old_keys = set()
for f in ("train.jsonl", "val.jsonl"):
    p = FT / "data" / f
    if p.exists():
        old_keys |= {ec.normalize_prompt(r["messages"][0]["content"]) for r in ec.load_jsonl(p)}
leaked = {i for i, r in enumerate(test) if ec.normalize_prompt(r["messages"][0]["content"]) in old_keys}
print(f"test={len(test)} leaked_to_old={len(leaked)}", file=sys.stderr)

out = {}
for pf in sorted((FT / "results/eval_v2_full/predictions").glob("*.jsonl")):
    rows = ec.load_jsonl(pf)
    assert len(rows) == len(test), pf
    scored = []
    for r in rows:
        s = ec.score_sample(r["gold"], r["pred"])
        scored.append((r["i"], r.get("source", test[r["i"]].get("source")), s))
    groups = {
        "all": [s for _, _, s in scored],
        "clean": [s for i, _, s in scored if i not in leaked],
        "leaked": [s for i, _, s in scored if i in leaked],
    }
    for src in ("v3", "grounded", "gsms"):
        groups[src] = [s for _, so, s in scored if so == src]
    out[pf.stem] = {k: {**ec.aggregate_scores(v), "n": len(v)} for k, v in groups.items()}
json.dump(out, sys.stdout, indent=1)
