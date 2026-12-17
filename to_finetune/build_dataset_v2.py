"""Build the v2 fine-tuning dataset for the Indian-law assistant (no LLM calls, no GPU).

Stages (all deterministic for a given --seed):
  A  v3-clean   stream finetuning_data/Indian-legal-data-v3 (Context Below 4096); strip Instruction/Input wrappers,
                rewrite placeholder headings, drop cut-off / looping / leaked-note / missing-context rows, dedup on the
                normalised question, shuffle and cap at --v3-cap.
B  gsms       GSMS-B/Indian-Legal-QA-BNS-BNSS-BSA (Apache-2.0): same filters, rows citing a section that is not in the
                LanceDB index (bns/bnss/bsa) are dropped.
C  grounded   For every central BNS/BNSS/BSA section: 2 questions, whose prompt is src.generation.build_prompt() with the
                correct section + distractors (same-number section of IPC/CrPC/Evidence Act, neighbouring sections); the
                answer is composed from the evidence text only. ~15% are abstentions (correct section withheld).
D  govintel   optional, CC BY-NC 4.0: written to optional_govintel_nc.jsonl; merged only with --include-govintel.
E  split      whole groups go to one split; val/test rows with word-3-gram Jaccard >= 0.8 to a train question are removed.
F  tokens     rows over 4096 tokens (Qwen tokenizer, chat-template wrapper) are dropped (done before E so group quotas are
                exact; the split self-check runs on the final rows).
G  outputs    to_finetune/data/v2/{train,val,test}.jsonl, optional_govintel_nc.jsonl, manifest.json, audit.md

Usage:  .venv/Scripts/python.exe to_finetune/build_dataset_v2.py [--v3-cap 30000] [--include-govintel] [--seed 42] [--limit N]
test.jsonl must never be used for early stopping or checkpoint selection.
"""
import argparse, json, random, re, statistics, sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from src.generation import build_prompt  # noqa: E402

V3_FILE = ROOT / "finetuning_data/Indian-legal-data-v3/Context Below 4096/below_4096_tokens.jsonl"
SRC_DIR = ROOT / "to_finetune/data/sources"
OUT_DIR = ROOT / "to_finetune/data/v2"
TOKENIZER = ROOT / "Models/legal-lora-vl-4b-1ep-adapter/tokenizer.json"
GSMS_REPO, GSMS_FILE = "GSMS-B/Indian-Legal-QA-BNS-BNSS-BSA", "bns_bnss_bsa_combined_legal_qa.jsonl"
GOV_REPO = "aashnasharma/govintel-legal-dataset"
MAX_TOKENS = 4096
ABSTAIN = "The available legal evidence is insufficient to answer this question."
ACTS = {"bns": "BNS", "bnss": "BNSS", "bsa": "BSA"}
OLD_TITLE = {"bns": "The Indian Penal Code, 1860", "bnss": "The Code of Criminal Procedure, 1973",
             "bsa": "The Indian Evidence Act, 1872"}
GSMS_ACT = {"BNS 2023": "bns", "BNSS 2023": "bnss", "BSA 2023": "bsa"}

# ----------------------------------------------------------------------------------------------- quality filters
WRAPPER = re.compile(r"(?im)^[ \t]*(?:#{1,6}[ \t]*(?:instruction|input|response)[ \t]*:?|(?:instruction|input|response)[ \t]*:)[ \t]*")
LEAK = re.compile(r"improved answer|refine and expand|original answer|#{1,6}\s*instruction|<\|im_|\[/?INST\]|</?s>|^\s*response\s*:", re.I | re.M)
MISSING_CTX = re.compile(r"\b(the|this|above|following|given|provided|aforementioned)\s+(case|judgment|passage|excerpt|text|facts|scenario|document|order|paragraph|context|statement)\b", re.I)
PLACEHOLDER_HEAD = re.compile(r"^(#{1,6})[ \t]*Subsection[ \t]+[\w().]+[ \t]*[:\-–—][ \t]*(\S.*)$", re.M)
BARE_SUBSECTION_HEAD = re.compile(r"^#{1,6}[ \t]*Subsection[ \t]+[\w().]+[ \t]*:?[ \t]*$\n?", re.M)


def norm(s):
    s = WRAPPER.sub(" ", s.lower())
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def clean_question(q):
    return re.sub(r"\n{3,}", "\n\n", WRAPPER.sub("", q)).strip()


def clean_answer(a):
    a = BARE_SUBSECTION_HEAD.sub("", PLACEHOLDER_HEAD.sub(r"\1 \2", a))
    return a.strip()


def cut_off(a):
    lines = [l for l in a.strip().splitlines() if l.strip()]
    if not lines:
        return True
    last = lines[-1].strip()
    return not (last[-1] in ".!?)]\"'" or last.startswith("#") or re.match(r"([-*•+]|\d+[.)])\s", last))


def loops(a):
    sents = [s.strip().lower() for s in re.split(r"(?<=[.!?])\s+|\n+", a) if len(s.split()) >= 6]
    return bool(sents) and Counter(sents).most_common(1)[0][1] >= 3


def reject_reason(q, a):
    """q/a already wrapper-stripped. Returns a drop reason or None."""
    if len(q) < 10: return "question_too_short"
    if len(a) < 20: return "answer_too_short"
    if LEAK.search(a) or LEAK.search(q): return "leaked_generator_notes"
    if "�" in q + a: return "mojibake"
    if cut_off(a): return "cut_off_answer"
    if loops(a): return "looping_answer"
    if MISSING_CTX.search(q) and len(q) < 400: return "missing_context_reference"
    if re.search(r"(?im)^#{1,6}\s*Subsection\s+\d", a): return "placeholder_heading"
    return None


def make_row(rid, source, group, q, a):
    return {"id": rid, "source": source, "group": group, "q": q,
            "messages": [{"role": "user", "content": q}, {"role": "assistant", "content": a}]}


def filter_pairs(pairs, source, stats, dedup=True, extra=None):
    """pairs: iterable of (id, group_or_None, question, answer, meta). Returns kept rows; fills stats[source]."""
    st = stats.setdefault(source, {"input": 0, "kept": 0, "drops": Counter()})
    seen, rows = set(), []
    for rid, group, q, a, meta in pairs:
        st["input"] += 1
        q, a = clean_question(q), clean_answer(a)
        why = reject_reason(q, a) or (extra(meta) if extra else None)
        if not why and dedup:
            k = norm(q)
            if k in seen: why = "duplicate_question"
            seen.add(k)
        if why:
            st["drops"][why] += 1
            continue
        rows.append(make_row(rid, source, group or norm(q), q, a))
    st["kept"] = len(rows)
    return rows


# ----------------------------------------------------------------------------------------------- stages A, B, D
def stage_v3(args, stats):
    def gen():
        with open(V3_FILE, encoding="utf-8") as f:
            for i, line in enumerate(f):
                if args.limit and i >= args.limit: break
                r = json.loads(line)
                yield f"v3-{i}", None, r.get("instruction", ""), r.get("output", ""), None
    rows = filter_pairs(gen(), "v3", stats)
    random.Random(args.seed).shuffle(rows)
    stats["v3"]["capped_out"] = max(0, len(rows) - args.v3_cap)
    rows = rows[: args.v3_cap]
    stats["v3"]["kept"] = len(rows)
    return rows


def hf_download(repo, filename, shas):
    from huggingface_hub import hf_hub_download, HfApi
    p = hf_hub_download(repo, filename, repo_type="dataset", local_dir=SRC_DIR / repo.split("/")[1])
    try:
        shas[repo] = HfApi().dataset_info(repo).sha
    except Exception as e:  # offline: file came from the local cache
        shas.setdefault(repo, f"unknown ({type(e).__name__})")
    return Path(p)


def stage_gsms(args, stats, shas, sections):
    path = hf_download(GSMS_REPO, GSMS_FILE, shas)
    def gen():
        with open(path, encoding="utf-8") as f:
            for i, line in enumerate(f):
                if args.limit and i >= args.limit: break
                r = json.loads(line)
                sec = str(r.get("section_number", r.get("sectionnumber", ""))).strip()  # stray column spelling
                yield f"gsms-{r.get('chunk_id')}-{i}", f"{GSMS_ACT.get(r.get('act'), r.get('act'))}:{sec}", r["question"], r["answer"], (GSMS_ACT.get(r.get("act")), sec)
    def missing(meta):
        return None if meta[0] and meta[1] in sections.get(meta[0], {}) else "cited_section_not_in_index"
    return filter_pairs(gen(), "gsms", stats, extra=missing)


def stage_govintel(args, stats, shas):
    def gen():
        n = 0
        for fn in ("data/train.jsonl", "data/eval.jsonl"):
            p = hf_download(GOV_REPO, fn, shas)
            with open(p, encoding="utf-8") as f:
                for line in f:
                    n += 1
                    if args.limit and n > args.limit: return
                    ms = json.loads(line)["messages"]
                    u = next((m["content"] for m in ms if m["role"] == "user"), "")
                    a = next((m["content"] for m in ms if m["role"] == "assistant"), "")
                    yield f"govintel-{n}", None, u, a, None
    return filter_pairs(gen(), "govintel", stats)


# ----------------------------------------------------------------------------------------------- stage C: grounded
def sec_key(s):
    m = re.match(r"(\d+)(.*)", s)
    return (int(m.group(1)), m.group(2)) if m else (10**9, s)


def load_sections():
    """{act_id: {section_number: {"title","heading","body"}}} for bns/bnss/bsa and their central old codes."""
    import lancedb
    tbl = lancedb.connect(str(ROOT / "data/lancedb")).open_table("acts")
    cols = ["act_id", "act_title", "section_number", "section_heading", "text", "chunk_id"]
    ids = {}
    for key, title in OLD_TITLE.items():
        t = tbl.search().where(f"act_title = '{title}' AND jurisdiction = 'CENTRAL'").select(["act_id"]).limit(100000).to_pandas()
        ids[key + "_old"] = t["act_id"].value_counts().index[0]
    ids.update({k: k for k in ACTS})
    print("old-code act ids:", {k: v for k, v in ids.items() if k.endswith("_old")})
    part_re, prefix_re = re.compile(r"\s*\(part \d+/\d+\)", re.I), re.compile(r"^\[[^\]\n]*\]\s*Section [^\n:]*:[^\n]*\n+")
    out = {}
    for name, aid in ids.items():
        df = tbl.search().where(f"act_id = '{aid}' AND jurisdiction = 'CENTRAL'").select(cols).limit(100000).to_pandas()
        by = defaultdict(list)
        for r in df.itertuples():
            m = re.search(r"\(part (\d+)/\d+\)", r.section_heading + " " + r.text[:300], re.I)
            by[str(r.section_number).strip()].append((int(m.group(1)) if m else 1, r.chunk_id, r))
        secs = {}
        for sn in sorted(by, key=sec_key):
            parts = sorted(by[sn], key=lambda x: (x[0], x[1]))
            r0 = parts[0][2]
            body = "\n".join(prefix_re.sub("", p[2].text, count=1).strip() for p in parts).strip()
            secs[sn] = {"title": r0.act_title, "heading": part_re.sub("", r0.section_heading).strip(), "body": body}
        out[name] = secs
        print(f"  {name}: {len(df)} chunks -> {len(secs)} sections")
    return out


def cap_words(text, n=350):
    ms = list(re.finditer(r"\S+", text))
    if len(ms) <= n: return text, False
    cut = text[: ms[n - 1].end()]
    ends = list(re.finditer(r"[.!?][\"'”)\]]*(?=\s|$)", cut))
    if ends and ends[-1].end() > len(cut) * 0.5: cut = cut[: ends[-1].end()]
    return cut.rstrip() + " …", True


def split_bullets(body):
    bullets = []
    for line in [l.strip() for l in body.split("\n") if l.strip()]:
        pos, want = [], 1
        for m in re.finditer(r"\((\d{1,2})\)(?=\s)", line):
            before = line[: m.start()].rstrip()
            if int(m.group(1)) == want and (not before or before[-1] in ".;:—–-”\""):
                pos.append(m.start()); want += 1
        starts = ([0] if len(pos) > 1 and pos[0] else []) + pos
        parts = [line] if len(pos) < 2 else [line[a:b].strip() for a, b in zip(starts, starts[1:] + [len(line)]) if line[a:b].strip()]
        for p in parts:
            bullets += [s.strip() for s in re.split(r"(?<=[.:;])\s+(?=(?:Explanation|Illustrations?|Exceptions?)\b)", p) if s.strip()]
    if len(bullets) == 1 and len(bullets[0].split()) > 80:
        bullets = [s for s in re.split(r"(?<=[a-z)]\.)\s+(?=[A-Z])", bullets[0]) if s.strip()]
    return bullets


QUESTIONS_NUM = ["What does Section {n} of the {title} provide?", "Explain Section {n} {abbr}.", "What is Section {n} of the {abbr}?",
                 "Can you explain what Section {n} {abbr} says?", "Summarise Section {n} of the {title}."]
QUESTIONS_HEAD = ["Which provision of the {abbr} deals with {h}, and what does it say?", "What is the law on {h} under the {abbr}?",
                  "What does the {abbr} say about {h}?"]
SUMMARY = ["Section {n} of the {title} deals with {h}.", "Under the {title}, Section {n} is titled “{head}”.",
           "Section {n} of the {abbr} covers {h}.", "The {title} addresses {h} in Section {n}."]
SUMMARY2 = ["The provision, as set out in the evidence, is summarised below.", "Its terms are set out in Evidence {k}.",
            "The wording of the provision is given below.", "The evidence supplies the text of the section, reproduced below."]
INTRO = ["The evidence provides the following:", "According to Evidence {k}:", "The text of the section reads as follows:", "In summary, the provision states:"]


def grounded_stage(args, secs, stats):
    st = stats.setdefault("grounded", {"input": 0, "kept": 0, "drops": Counter(), "abstain": 0})
    rows = []
    for act, abbr in ACTS.items():
        acts = secs[act]; old = secs[act + "_old"]; order = sorted(acts, key=sec_key)
        use = order[: args.limit] if args.limit else order
        title, old_title = acts[order[0]]["title"], old[next(iter(old))]["title"]
        for n in use:
            s = acts[n]
            for k in range(2):
                st["input"] += 1
                rng = random.Random(f"{args.seed}-{act}-{n}-{k}")
                if len(s["body"]) < 40:
                    st["drops"]["section_text_too_short"] += 1; continue
                abstain = rng.random() < 0.15
                tnt = title[4:] if title.startswith("The ") else title
                heading = re.sub(r"[\s.;,:]+$", "", s["heading"]).lower()
                tpls = QUESTIONS_NUM if abstain else QUESTIONS_NUM + QUESTIONS_HEAD
                if k == 0: tpl = rng.choice(tpls)
                else: tpl = rng.choice([t for t in tpls if t != rows[-1]["_tpl"]])
                q = tpl.format(n=n, title=tnt, abbr=abbr, h=heading)
                body, truncated = cap_words(s["body"])
                correct = f"Section {n}: {s['heading']}\n\n{body}"
                # distractors
                i = order.index(n)
                near = [order[j] for j in range(max(0, i - 3), min(len(order), i + 4)) if j != i]
                far = [x for x in order if x != n and x not in near]
                dis = []
                if n in old and old[n]["body"].strip() != s["body"].strip():
                    dis.append((old_title, n, old[n], True))
                picks = [rng.choice(near)] + [rng.choice(far) for _ in range(3)]
                for x in picks:
                    if len(dis) >= 3: break
                    if x not in [d[1] for d in dis if not d[3]] and acts[x]["body"].strip() != s["body"].strip():
                        dis.append((title, x, acts[x], False))
                ev = [(t, x, d, o) for t, x, d, o in dis]
                if not abstain:
                    ev.append((title, n, s, None))
                rng.shuffle(ev)
                chunks, texts = [], []
                for t, x, d, o in ev:
                    txt = correct if o is None else f"Section {x}: {d['heading']}\n\n{cap_words(d['body'])[0]}"
                    chunks.append({"paper_title": t, "page": x, "text": txt}); texts.append(txt)
                prompt = build_prompt(q, chunks)
                assert (correct in prompt) == (not abstain), (act, n, abstain)
                if abstain:
                    st["abstain"] += 1
                    lines = [f"- Evidence {i + 1} is Section {x} of {t}." for i, (t, x, d, o) in enumerate(ev)]
                    same = [i + 1 for i, (t, x, d, o) in enumerate(ev) if x == n]
                    a = f"{ABSTAIN}\n\nThe evidence supplied contains only these provisions:\n" + "\n".join(lines)
                    a += f"\n\nSection {n} of the {tnt} is not among them, so its text cannot be stated from this evidence."
                    if same:
                        a += f" Evidence {same[0]} is Section {n} of {old_title}, which is a different (older) law and cannot stand in for Section {n} of {abbr}."
                    a += f"\n\n### \U0001F4DC Relied Statutes & Authorities\n- None: the evidence does not contain Section {n} of the {tnt}."
                else:
                    pos = [i + 1 for i, e in enumerate(ev) if e[3] is None][0]
                    fmt = dict(n=n, title=tnt, abbr=abbr, h=heading, head=s["heading"], k=pos)
                    bl = split_bullets(body.removesuffix(" …"))
                    if truncated: bl.append("The section continues beyond the extract shown in the evidence.")
                    summ = rng.choice(SUMMARY).format(**fmt) + " " + rng.choice(SUMMARY2).format(**fmt)
                    a = f"### Summary\n{summ}\n\n### Key Provisions\n{rng.choice(INTRO).format(**fmt)}\n" + "\n".join(f"- {b}" for b in bl)
                    olds = [i + 1 for i, e in enumerate(ev) if e[3] is True]
                    if olds:
                        a += (f"\n\n### Note on the evidence\nEvidence {olds[0]} is Section {n} of {old_title}, a different law, "
                              f"so it was not relied on for Section {n} of {abbr}.")
                    a += f"\n\n### \U0001F4DC Relied Statutes & Authorities\n- Section {n}, {title} (Evidence {pos})"
                r = make_row(f"grounded-{act}-{n}-{k}", "grounded", f"{act}:{n}", q, a)
                r["messages"][0]["content"] = prompt
                r["_tpl"] = tpl; r["abstain"] = abstain
                rows.append(r)
    for r in rows: r.pop("_tpl", None)
    st["kept"] = len(rows)
    return rows


# ----------------------------------------------------------------------------------------------- stages E, F
def token_check(rows, tok, stats):
    texts = [f"<|im_start|>user\n{r['messages'][0]['content']}<|im_end|>\n<|im_start|>assistant\n{r['messages'][1]['content']}<|im_end|>" for r in rows]
    out = []
    for r, e in zip(rows, tok.encode_batch(texts)):
        r["tokens"] = len(e.ids)
        if r["tokens"] > MAX_TOKENS:
            stats[r["source"]]["drops"]["over_4096_tokens"] += 1
        else:
            out.append(r)
    return out


def shingles(q):
    w = norm(q).split()
    return {" ".join(w[i:i + 3]) for i in range(max(1, len(w) - 2))}


def near_dups(queries, train_index, thr=0.8):
    """Indices of `queries` whose 3-gram Jaccard with some train question is >= thr (inverted shingle index)."""
    bad = set()
    for qi, q in enumerate(queries):
        A = shingles(q); hits = Counter()
        for s in A:
            for t in train_index["post"].get(s, ()):
                hits[t] += 1
        for t, inter in hits.items():
            if inter / (len(A) + train_index["size"][t] - inter) >= thr:
                bad.add(qi); break
    return bad


def split_rows(rows, args, stats):
    rng = random.Random(args.seed)
    by_src = defaultdict(list)
    for r in rows: by_src[r["source"]].append(r)
    total = len(rows)
    test_target = {"v3": 300, "gsms": 100, "grounded": 200, "govintel": 0}
    split = {}
    for src, rs in sorted(by_src.items()):
        n = len(rs)
        t_t = min(test_target.get(src, 0), int(0.1 * n))
        v_t = min(round(1000 * n / total), int(0.1 * n))
        groups = defaultdict(list)
        for r in rs: groups[r["group"]].append(r)
        keys = sorted(groups); rng.shuffle(keys)
        cur, cnt = "test", 0
        for g in keys:
            if cur == "test" and cnt >= t_t: cur, cnt = "val", 0
            if cur == "val" and cnt >= v_t: cur, cnt = "train", 0
            for r in groups[g]: split[r["id"]] = cur
            cnt += len(groups[g])
    out = {"train": [], "val": [], "test": []}
    for r in rows: out[split[r["id"]]].append(r)
    # near-duplicate removal against train
    post, size = defaultdict(list), []
    for i, r in enumerate(out["train"]):
        sh = shingles(r["q"]); size.append(len(sh))
        for s in sh: post[s].append(i)
    idx = {"post": post, "size": size}
    removed = Counter()
    for sp in ("val", "test"):
        bad = near_dups([r["q"] for r in out[sp]], idx)
        for i in bad: removed[f"{sp}:{out[sp][i]['source']}"] += 1
        out[sp] = [r for i, r in enumerate(out[sp]) if i not in bad]
    # self-check (independent exact check + a second near-dup pass + group disjointness)
    tr_norm = {norm(r["q"]) for r in out["train"]}
    for sp in ("val", "test"):
        assert not any(norm(r["q"]) in tr_norm for r in out[sp]), f"exact overlap {sp}/train"
        assert not near_dups([r["q"] for r in out[sp]], idx), f"near-dup {sp}/train"
    gs = {sp: {(r["source"], r["group"]) for r in out[sp]} for sp in out}
    assert not (gs["train"] & gs["val"]) and not (gs["train"] & gs["test"]) and not (gs["val"] & gs["test"]), "group leak"
    print("self-check OK: 0 exact overlaps, 0 near-dups (>=0.8), groups disjoint")
    stats["_split_near_dup_removed"] = dict(removed)
    return out


# ----------------------------------------------------------------------------------------------- main
def write_jsonl(path, rows):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        for r in rows:
            f.write(json.dumps({k: r[k] for k in ("id", "source", "group", "messages")}, ensure_ascii=False) + "\n")


def tok_stats(rows):
    out = {}
    for src in sorted({r["source"] for r in rows}):
        t = sorted(r["tokens"] for r in rows if r["source"] == src)
        out[src] = {"n": len(t), "median": int(statistics.median(t)), "p95": t[min(len(t) - 1, int(0.95 * len(t)))], "max": t[-1]}
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--v3-cap", type=int, default=30000)
    ap.add_argument("--include-govintel", action="store_true")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--limit", type=int, default=0, help="process only N rows of each source (smoke test)")
    args = ap.parse_args()
    OUT_DIR.mkdir(parents=True, exist_ok=True); SRC_DIR.mkdir(parents=True, exist_ok=True)
    stats, shas = {}, {}

    print("[C] loading sections from LanceDB"); secs = load_sections()
    print("[A] v3"); v3 = stage_v3(args, stats)
    print("[B] gsms"); gsms = stage_gsms(args, stats, shas, secs)
    print("[C] grounded"); grounded = grounded_stage(args, secs, stats)
    print("[D] govintel"); gov = stage_govintel(args, stats, shas)

    from tokenizers import Tokenizer
    tok = Tokenizer.from_file(str(TOKENIZER))
    print("[F] token check")
    gov_t = token_check(gov, tok, stats); write_jsonl(OUT_DIR / "optional_govintel_nc.jsonl", gov_t)
    pool = token_check(v3, tok, stats) + token_check(gsms, tok, stats) + token_check(grounded, tok, stats)
    if args.include_govintel: pool += gov_t
    for s in stats.values():
        if "drops" in s: s["kept_after_token_check"] = s["input"] - sum(s["drops"].values()) - s.get("capped_out", 0)

    print("[E] split"); sp = split_rows(pool, args, stats)
    for name, rs in sp.items():  # shuffled, so the first N rows of any split are a fair sample of every source
        random.Random(f"{args.seed}-write-{name}").shuffle(rs)
        write_jsonl(OUT_DIR / f"{name}.jsonl", rs)
    allrows = sp["train"] + sp["val"] + sp["test"]
    ts = tok_stats(allrows)
    counts = {name: dict(Counter(r["source"] for r in rs), total=len(rs)) for name, rs in sp.items()}
    manifest = {
        "build_date": date.today().isoformat(), "seed": args.seed, "args": vars(args),
        "sources": {
            "v3": {"path": str(V3_FILE.relative_to(ROOT)), "license": "not recorded locally (check source dataset card)"},
            "gsms": {"url": f"https://huggingface.co/datasets/{GSMS_REPO}", "license": "Apache-2.0", "sha": shas.get(GSMS_REPO)},
            "grounded": {"url": "generated from data/lancedb (central BNS/BNSS/BSA)", "license": "derived from statute text"},
            "govintel": {"url": f"https://huggingface.co/datasets/{GOV_REPO}", "license": "CC BY-NC 4.0 (non-commercial)",
                         "sha": shas.get(GOV_REPO), "merged_into_train_val": args.include_govintel}},
        "stages": {k: ({**v, "drops": dict(v["drops"])} if isinstance(v, dict) and "drops" in v else v) for k, v in stats.items()},
        "split_sizes": counts, "token_stats": ts, "max_tokens": MAX_TOKENS, "abstain_rows_grounded": sum(1 for r in allrows if r.get("abstain")),
    }
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    md = [f"# Dataset v2 audit ({manifest['build_date']}, seed {args.seed})", "",
          "**test.jsonl must never be used for early stopping or checkpoint selection.**", "", "## Split sizes", "",
          "| split | " + " | ".join(["v3", "gsms", "grounded", "govintel", "total"]) + " |", "|---|---|---|---|---|---|"]
    md += [f"| {n} | " + " | ".join(str(c.get(s, 0)) for s in ["v3", "gsms", "grounded", "govintel", "total"]) + " |" for n, c in counts.items()]
    md += ["", "## Per-stage input / kept / drops", ""]
    for k, v in stats.items():
        if isinstance(v, dict) and "drops" in v:
            md.append(f"- **{k}**: input {v['input']}, kept {v['kept']}, drops {dict(v['drops'])}" + (f", capped out {v['capped_out']}" if v.get("capped_out") else ""))
    md.append(f"- **near-dup removal from val/test**: {stats['_split_near_dup_removed']}")
    md += ["", "## Tokens (Qwen tokenizer, chat-template wrapped)", "", "| source | n | median | p95 | max |", "|---|---|---|---|---|"]
    md += [f"| {s} | {t['n']} | {t['median']} | {t['p95']} | {t['max']} |" for s, t in ts.items()]
    md += ["", "## Samples (truncated)"]
    for s in sorted({r["source"] for r in allrows}):
        for r in [r for r in allrows if r["source"] == s][:2]:
            md += ["", f"### {r['id']} ({s})", "**user:**", "```", r["messages"][0]["content"][:600], "```", "**assistant:**", "```", r["messages"][1]["content"][:600], "```"]
    (OUT_DIR / "audit.md").write_text("\n".join(md), encoding="utf-8")

    print("\n=== final counts ===")
    for n, c in counts.items(): print(f"{n:6s}", c)
    for k, v in stats.items():
        if isinstance(v, dict) and "drops" in v: print(f"drops[{k}]: input={v['input']} kept={v['kept']} {dict(v['drops'])}")
    print("near-dup removed:", stats["_split_near_dup_removed"])
    print("tokens:", json.dumps(ts))


if __name__ == "__main__":
    main()
