"""
evaluate_cluster.py - Master Unified Indian Legal Benchmark Suite for HPC Cluster & Local GPU.
Located in: to_finetune/evaluate_cluster.py
Outputs to: to_finetune/evaluation_report/

Evaluates Indian Legal Models on held-out test questions (--test-data, e.g. data/v2/test.jsonl):
  1. Qwen3-VL-4B (Base)                   [Cluster 48GB GPU / Local GPU]
  2. Qwen3-VL-4B (Fine-Tuned 1-Epoch)     [Cluster 48GB GPU / Local GPU]
  3. Qwen3-VL-4B (Fine-Tuned 2-Epoch)     [Cluster 48GB GPU / Local GPU]
  4. Qwen3-VL-4B (Fine-Tuned 4-Epoch)     [Cluster 48GB GPU / Local GPU] (if completed)
  5. Qwen3-VL-8B (Base)                   [Cluster 48GB GPU / Local GPU]
  6. Qwen3-VL-8B (Fine-Tuned Legal LoRA)  [Cluster 48GB GPU / Local GPU]
  7. Google Gemini 3.7 Flash              [Cloud API, Zero VRAM]

Metrics Suite:
  - Language Modeling Quality:
      * Eval Cross-Entropy Loss (NLL) ↓
      * Perplexity (PPL) = exp(Loss) ↓
  - Lexical & Statutory Precision:
      * ROUGE-1 (Unigram), ROUGE-2 (Legal bigrams), ROUGE-L (Sentence flow)
      * BLEU-1, BLEU-2, BLEU-4 (Exact statutory n-gram precision)
  - Legal Domain Specialization:
      * Legal Citation Recall, Precision & F1 (Acts, Sections, Articles, SC/HC judgments)
      * Legal Terminology Density / Indian Procedural Keyword Coverage
  - Resource & Latency:
      * Generation Throughput (tokens/sec) ↑
      * Average Response Latency (seconds/query) ↓
      * Peak GPU VRAM footprint (GB) ↓

Outputs:
  - to_finetune/evaluation_report/evaluation_report.md
  - to_finetune/evaluation_report/evaluation_report.json
  - to_finetune/evaluation_report/evaluation_summary.md
"""

import argparse
import gc
import importlib.util
import json
import math
import os
import re
import sys
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import hashlib
import socket
import time
import urllib.error
import urllib.request
from collections import Counter
from pathlib import Path

# torch / transformers / modeling are imported lazily inside evaluate_local_model so that
# --help, --dry-run and the metric functions work without a GPU stack.
try:
    from tqdm import tqdm
except ImportError:  # pragma: no cover
    def tqdm(it, **_kw):
        return it

# ======================================================================
# CONFIGURATION & API KEYS
# Never hardcode keys here: put GEMINI_API_KEY in .env (git-ignored) or the shell environment.
# ======================================================================
GEMINI_API_KEY = ""  # set GEMINI_API_KEY in .env or the environment

THIS_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = THIS_DIR.parent

# Try loading .env if available
try:
    from dotenv import load_dotenv
    load_dotenv(THIS_DIR / ".env")
    load_dotenv(PROJECT_ROOT / ".env")
except ImportError:
    pass

# Adaptive path resolvers for Plaksha HPC Cluster and Local Windows
CLUSTER_USER = os.environ.get("USER", "ishan.jawale.pg26")
USER_HOME = Path(os.environ.get("HOME", f"/home/{CLUSTER_USER}"))
SCRATCH_DIR = Path(os.environ.get("SCRATCH", f"/scratch/{CLUSTER_USER}"))

def resolve_model_dir() -> Path:
    candidates = [
        SCRATCH_DIR / "models",
        Path(f"/scratch/ishan.jawale.pg26/models"),
        PROJECT_ROOT / "Models",
        PROJECT_ROOT / "models",
        THIS_DIR / "models",
    ]
    for c in candidates:
        if c.exists():
            return c
    return SCRATCH_DIR / "models"

MODELS_DIR = resolve_model_dir()

def resolve_base_model_path(size_tag: str, explicit_path: str = None) -> Path | None:
    """Explicit path must exist (else error). Auto-search only considers Qwen3-VL bases:
    the adapters were trained on the VL checkpoints, never fall back to a text-only Qwen3."""
    if explicit_path:
        p = Path(explicit_path)
        if not p.exists():
            sys.exit(f"Error: explicit base model path does not exist: {explicit_path}")
        return p
    tag = "4B" if "4b" in size_tag.lower() else "8B"
    candidates = [
        # Cluster scratch locations
        Path(f"/scratch/ishan.jawale.pg26/models/Qwen3-VL-{tag}-Instruct"),
        SCRATCH_DIR / "models" / f"Qwen3-VL-{tag}-Instruct",
        # Home directory locations
        USER_HOME / "models" / f"Qwen3-VL-{tag}-Instruct",
        # Local workspace locations
        MODELS_DIR / f"Qwen3-VL-{tag}-Instruct",
        PROJECT_ROOT / "Models" / f"Qwen3-VL-{tag}-Instruct",
        PROJECT_ROOT / "models" / f"Qwen3-VL-{tag}-Instruct",
    ]
    for c in candidates:
        if c.exists() and ((c / "config.json").exists() or any(c.glob("*.json"))):
            return c
    return None

def resolve_adapter_path(size_tag: str, explicit_path: str = None) -> Path | None:
    if explicit_path:
        p = Path(explicit_path)
        if not p.exists():
            sys.exit(f"Error: explicit adapter path does not exist: {explicit_path}")
        return p
    tag = size_tag.lower()

    if "1ep" in tag or "1epoch" in tag:
        candidates = [
            Path(f"/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b-1ep/final_adapter"),
            USER_HOME / "legal_lora_out" / "legal-lora-vl-4b-1ep" / "final_adapter",
            Path(f"/scratch/ishan.jawale.pg26/legal_lora/legal-lora-vl-4b-1ep/final"),
            SCRATCH_DIR / "legal_lora" / "legal-lora-vl-4b-1ep" / "final",
            MODELS_DIR / "legal-lora-vl-4b-1ep-adapter",
            PROJECT_ROOT / "Models" / "legal-lora-vl-4b-1ep-adapter",
        ]
    elif "4ep" in tag or "4epoch" in tag:
        candidates = [
            Path(f"/scratch/ishan.jawale.pg26/legal_lora/legal-lora-vl-4b-4ep/final"),
            SCRATCH_DIR / "legal_lora" / "legal-lora-vl-4b-4ep" / "final",
            Path(f"/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b-4ep/final_adapter"),
            USER_HOME / "legal_lora_out" / "legal-lora-vl-4b-4ep" / "final_adapter",
            Path(f"/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b-4ep/checkpoint-3800"),
            USER_HOME / "legal_lora_out" / "legal-lora-vl-4b-4ep" / "checkpoint-3800",
            Path(f"/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b-4ep/checkpoint-2800"),
            USER_HOME / "legal_lora_out" / "legal-lora-vl-4b-4ep" / "checkpoint-2800",
            MODELS_DIR / "legal-lora-vl-4b-4ep-adapter",
            PROJECT_ROOT / "Models" / "legal-lora-vl-4b-4ep-adapter",
        ]
    elif "4b" in tag:
        candidates = [
            Path(f"/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-4b/final_adapter"),
            USER_HOME / "legal_lora_out" / "legal-lora-vl-4b" / "final_adapter",
            Path(f"/scratch/ishan.jawale.pg26/legal_lora/legal-lora-vl-4b/final"),
            SCRATCH_DIR / "legal_lora" / "legal-lora-vl-4b" / "final",
            MODELS_DIR / "legal-lora-vl-4b-adapter",
            PROJECT_ROOT / "Models" / "legal-lora-vl-4b-adapter",
        ]
    else:  # 8B
        candidates = [
            Path(f"/home/ishan.jawale.pg26/legal_lora_out/legal-lora-vl-8b/final_adapter"),
            USER_HOME / "legal_lora_out" / "legal-lora-vl-8b" / "final_adapter",
            Path(f"/home/ishan.jawale.pg26/legal_lora_out/legal-lora-8b/final_adapter"),
            USER_HOME / "legal_lora_out" / "legal-lora-8b" / "final_adapter",
            Path(f"/scratch/ishan.jawale.pg26/legal_lora/legal-lora-vl-8b/final"),
            SCRATCH_DIR / "legal_lora" / "legal-lora-vl-8b" / "final",
            MODELS_DIR / "legal-lora-vl-8b-adapter",
            PROJECT_ROOT / "Models" / "legal-lora-vl-8b-adapter",
        ]
        
    for c in candidates:
        if c.exists() and any(c.iterdir()):
            return c
    return None


# ======================================================================
# Adapter / base consistency check
# ======================================================================
def adapter_declared_base(adapter_path: Path) -> str | None:
    cfg = Path(adapter_path) / "adapter_config.json"
    if not cfg.exists():
        return None
    try:
        return json.loads(cfg.read_text(encoding="utf-8")).get("base_model_name_or_path")
    except Exception:
        return None

def check_adapter_base(label: str, adapter_path: Path, size_tag: str) -> str | None:
    """Warn if adapter_config.json names a model of a different size than the base we will use."""
    declared = adapter_declared_base(adapter_path)
    if not declared:
        print(f"[WARN] {label}: no adapter_config.json / base_model_name_or_path at {adapter_path}", flush=True)
        return None
    sizes = re.findall(r"(?<![0-9A-Za-z])(\d+(?:\.\d+)?)[bB](?![A-Za-z])", declared)
    want = size_tag.upper().rstrip("B")
    if sizes and want not in sizes:
        print(f"[WARN] {label}: adapter was trained on '{declared}' (size {'/'.join(sizes)}B) "
              f"but is being attached to a {size_tag} base!", flush=True)
    return declared


# ======================================================================
# Metrics Computation (Pure Python, fast, self-contained)
# ======================================================================
def tokenize_words(text: str) -> list[str]:
    return re.findall(r"\w+|[^\w\s]", text.lower())

def _mean(xs):
    xs = list(xs)
    return (sum(xs) / len(xs)) if xs else None

def bleu_stats(reference: list[str], hypothesis: list[str], max_n: int = 4) -> dict:
    """Clipped n-gram matches / totals for one (reference, hypothesis) pair, for corpus BLEU."""
    matches, totals = [], []
    for n in range(1, max_n + 1):
        hyp_c = Counter(tuple(hypothesis[i:i + n]) for i in range(len(hypothesis) - n + 1))
        ref_c = Counter(tuple(reference[i:i + n]) for i in range(len(reference) - n + 1))
        matches.append(sum(min(c, ref_c.get(g, 0)) for g, c in hyp_c.items()))
        totals.append(max(len(hypothesis) - n + 1, 0))
    return {"matches": matches, "totals": totals, "hyp_len": len(hypothesis), "ref_len": len(reference)}

def corpus_bleu(stats: list[dict], max_n: int = 4) -> dict[str, float]:
    """Corpus-level BLEU-1..4 (only 1, 2, 4 reported): n-gram matches and lengths are summed
    over ALL samples first, then one geometric mean and one brevity penalty are applied.
    No smoothing (a zero n-gram precision at corpus level gives 0). Scores in [0, 100], unrounded."""
    keys = {n: f"bleu_{n}" for n in (1, 2, 4) if n <= max_n}
    if not stats:
        return {k: 0.0 for k in keys.values()}
    M = [sum(s["matches"][i] for s in stats) for i in range(max_n)]
    T = [sum(s["totals"][i] for s in stats) for i in range(max_n)]
    hyp_len = sum(s["hyp_len"] for s in stats)
    ref_len = sum(s["ref_len"] for s in stats)
    if hyp_len == 0:
        return {k: 0.0 for k in keys.values()}
    bp = 1.0 if hyp_len > ref_len else math.exp(1 - ref_len / hyp_len)
    out = {}
    for n, key in keys.items():
        if any(M[i] == 0 or T[i] == 0 for i in range(n)):
            out[key] = 0.0
        else:
            out[key] = bp * math.exp(sum(math.log(M[i] / T[i]) for i in range(n)) / n) * 100.0
    return out

def compute_rouge_lcs(ref: list[str], hyp: list[str]) -> float:
    m, n = len(ref), len(hyp)
    if m == 0 or n == 0:
        return 0.0
    dp = [0] * (n + 1)
    for i in range(1, m + 1):
        prev = 0
        for j in range(1, n + 1):
            temp = dp[j]
            if ref[i - 1] == hyp[j - 1]:
                dp[j] = prev + 1
            else:
                dp[j] = max(dp[j], dp[j - 1])
            prev = temp
    return dp[n]

def compute_rouge(reference: list[str], hypothesis: list[str]) -> dict[str, float]:
    """ROUGE-1/2/L F1 in percent (unrounded; rounding happens once, after averaging)."""
    if not hypothesis or not reference:
        return {"rouge_1": 0.0, "rouge_2": 0.0, "rouge_l": 0.0}
    ref_1, hyp_1 = Counter(reference), Counter(hypothesis)
    overlap_1 = sum(min(count, ref_1.get(w, 0)) for w, count in hyp_1.items())
    p1 = overlap_1 / max(1, len(hypothesis))
    r1 = overlap_1 / max(1, len(reference))
    f1_1 = 2 * p1 * r1 / max(1e-8, p1 + r1)

    hyp_2 = Counter([tuple(hypothesis[i:i + 2]) for i in range(len(hypothesis) - 1)])
    ref_2 = Counter([tuple(reference[i:i + 2]) for i in range(len(reference) - 1)])
    overlap_2 = sum(min(count, ref_2.get(w, 0)) for w, count in hyp_2.items())
    p2 = overlap_2 / max(1, len(hypothesis) - 1)
    r2 = overlap_2 / max(1, len(reference) - 1)
    f1_2 = 2 * p2 * r2 / max(1e-8, p2 + r2)

    lcs = compute_rouge_lcs(reference, hypothesis)
    rl = lcs / max(1, len(reference))
    pl = lcs / max(1, len(hypothesis))
    fl = 2 * pl * rl / max(1e-8, pl + rl)
    return {"rouge_1": f1_1 * 100, "rouge_2": f1_2 * 100, "rouge_l": fl * 100}

# Indian statutory citation entities. Only SPECIFIC references count: section / article numbers
# (with sub-sections), Order-Rule pairs, "Act <year>", and named codes. Generic nouns such as
# "high court", "supreme court", "tribunal", "SLP" or a bare "rule 5" are deliberately excluded
# because they appear in nearly every legal answer and inflate precision/recall.
# Lookarounds (not \b) are used so that a trailing ")" in "section 5(1)" is kept.
LEGAL_CITATION_REGEX = re.compile(
    r"(?<![0-9a-z])("
    r"(?:section|sec\.)\s*\d+[a-z]?(?:\(\w{1,3}\))*|"
    r"(?:article|art\.)\s*\d+[a-z]?(?:\(\w{1,3}\))*|"
    r"order\s+(?:\d+|[ivxlcdm]+)\s+rule\s+\d+[a-z]?|"
    r"order\s+\d+[a-z]?|"
    r"act,?\s+(?:of\s+)?\d{4}|"
    r"code\s+of\s+civil\s+procedure|cpc|"
    r"code\s+of\s+criminal\s+procedure|crpc|"
    r"indian\s+penal\s+code|ipc|"
    r"bharatiya\s+nyaya\s+sanhita|bns|"
    r"bharatiya\s+nagarik\s+suraksha\s+sanhita|bnss|"
    r"bharatiya\s+sakshya\s+adhiniyam|bsa|"
    r"indian\s+evidence\s+act|iea|"
    r"constitution\s+of\s+india"
    r")(?![0-9a-z])",
    re.IGNORECASE,
)

_CITATION_ALIASES = {
    "code of civil procedure": "cpc", "code of criminal procedure": "crpc", "indian penal code": "ipc",
    "bharatiya nyaya sanhita": "bns", "bharatiya nagarik suraksha sanhita": "bnss",
    "bharatiya sakshya adhiniyam": "bsa", "indian evidence act": "iea",
}

def _normalize_citation(text: str) -> str:
    t = re.sub(r"\s+", " ", text.lower().strip())
    t = re.sub(r"^sec\.\s*", "section ", t)
    t = re.sub(r"^art\.\s*", "article ", t)
    t = re.sub(r"^section\s+", "section ", t)
    t = re.sub(r"^article\s+", "article ", t)
    t = t.replace("act, ", "act ").replace("act of ", "act ")
    return _CITATION_ALIASES.get(t, t)

def extract_citations(text: str) -> set[str]:
    return {_normalize_citation(m.group(0)) for m in LEGAL_CITATION_REGEX.finditer(text)}

def compute_legal_citation_metrics(gold: str, pred: str) -> dict[str, float] | None:
    """Set-based citation P/R/F1 (percent). Returns None when the gold answer cites nothing:
    such items are 'not applicable' and must be excluded from means (not scored 100)."""
    gold_entities = extract_citations(gold)
    if not gold_entities:
        return None
    pred_entities = extract_citations(pred)
    overlap = len(gold_entities & pred_entities)
    rec = (overlap / len(gold_entities)) * 100.0
    prec = ((overlap / len(pred_entities)) * 100.0) if pred_entities else 0.0
    f1 = (2 * prec * rec) / (prec + rec) if (prec + rec) > 0 else 0.0
    return {"citation_recall": rec, "citation_precision": prec, "citation_f1": f1}

# Canonical Indian Legal Terminology Keywords
LEGAL_KEYWORDS = [
    "plaintiff", "defendant", "appellant", "respondent", "petitioner", "jurisdiction",
    "ad interim", "injunction", "prima facie", "balance of convenience", "irreparable loss",
    "res judicata", "locus standi", "ultra vires", "mandamus", "certiorari", "habeas corpus",
    "quash", "decree", "mesne profits", "cognizable", "non-bailable", "anticipatory bail",
    "ratio decidendi", "obiter dicta", "cause of action", "limitation", "estoppel",
    "restitution", "summons", "warrant", "affidavit", "pleading", "written statement",
    "compromise decree", "admissibility", "substantive law", "procedural law"
]

def compute_legal_terminology_density(text: str) -> float:
    text_lower = text.lower()
    matches = sum(1 for kw in LEGAL_KEYWORDS if kw in text_lower)
    return (matches / max(1, len(LEGAL_KEYWORDS))) * 100


def score_sample(gold: str, pred: str) -> dict:
    """All per-sample metrics for one scored (non-failed) answer."""
    ref_words, hyp_words = tokenize_words(gold), tokenize_words(pred)
    return {
        "rouge": compute_rouge(ref_words, hyp_words),
        "bleu": bleu_stats(ref_words, hyp_words),
        "cit": compute_legal_citation_metrics(gold, pred),
        "term": compute_legal_terminology_density(pred),
    }

def _r(x, nd=2):
    return None if x is None else round(float(x), nd)

def aggregate_scores(scored: list[dict]) -> dict:
    """Means over scored samples only. Citation means only over applicable items."""
    bl = corpus_bleu([s["bleu"] for s in scored])
    cits = [s["cit"] for s in scored if s["cit"] is not None]
    return {
        "rouge_1": _r(_mean(s["rouge"]["rouge_1"] for s in scored)),
        "rouge_2": _r(_mean(s["rouge"]["rouge_2"] for s in scored)),
        "rouge_l": _r(_mean(s["rouge"]["rouge_l"] for s in scored)),
        "bleu_1": _r(bl["bleu_1"]), "bleu_2": _r(bl["bleu_2"]), "bleu_4": _r(bl["bleu_4"]),
        "bleu_note": "corpus-level (n-gram counts summed over all scored samples)",
        "citation_recall": _r(_mean(c["citation_recall"] for c in cits)),
        "citation_precision": _r(_mean(c["citation_precision"] for c in cits)),
        "citation_f1": _r(_mean(c["citation_f1"] for c in cits)),
        "n_citation_applicable": len(cits),
        "legal_terminology_density": _r(_mean(s["term"] for s in scored)),
    }


# ======================================================================
# Local / Cluster GPU Model Loader & Evaluator
# ======================================================================
IM_END = "<|im_end|>"
MAX_FAILURE_PRINTS = 5

def _finish_result(label, type_tag, scored, gen_times, gen_tokens, n_cap_hit, n_total, sample_records, extra):
    agg = aggregate_scores(scored) if scored else {}
    res = {
        "label": label,
        "type": type_tag,
        **agg,
        "tokens_per_sec": round(sum(gen_tokens) / max(0.01, sum(gen_times)), 1) if gen_times else None,
        "avg_latency_sec": _r(_mean(gen_times)),
        "cap_hit_rate": round(100.0 * n_cap_hit / n_total, 1) if n_total else None,
        "n_samples": n_total,
        "n_scored": len(scored),
        "samples": sample_records,
    }
    res.update(extra)
    return res


def evaluate_local_model(
    label: str,
    base_model_path: Path,
    adapter_path: Path | None,
    samples: list[dict],
    max_gen_tokens: int = 768,
    quant_mode: str = "auto",
    decoding: str = "greedy",
    seed: int = 42,
    gen_batch_size: int = 1,
    predictions_path: Path | None = None,
) -> dict:
    import torch
    from transformers import AutoConfig
    from modeling import add_mm_ids, chat_prompt_text, load_tokenizer, probe_text_only

    print(f"\n" + "=" * 80, flush=True)
    print(f"Loading & Evaluating: {label}", flush=True)
    print(f"Base Model: {base_model_path}", flush=True)
    if adapter_path:
        print(f"Adapter:    {adapter_path}", flush=True)
    print("=" * 80, flush=True)

    if torch.cuda.is_available():
        torch.cuda.empty_cache()
        torch.cuda.reset_peak_memory_stats()
        vram_total_gb = torch.cuda.get_device_properties(0).total_memory / (1024**3)
        device_name = torch.cuda.get_device_name(0)
        print(f"GPU: {device_name} ({vram_total_gb:.1f} GiB VRAM)", flush=True)
    else:
        vram_total_gb = 0.0
        print("Running on CPU mode (No CUDA GPU detected)", flush=True)

    # Detect architecture (VL vs text-only CausalLM)
    cfg = AutoConfig.from_pretrained(str(base_model_path), trust_remote_code=False)
    is_vl = "vl" in cfg.to_dict().get("model_type", "").lower()
    if is_vl:
        from transformers import AutoModelForImageTextToText as AutoCls
    else:
        from transformers import AutoModelForCausalLM as AutoCls

    has_bnb = importlib.util.find_spec("bitsandbytes") is not None
    bf16_ok = torch.cuda.is_available() and torch.cuda.is_bf16_supported()

    # Precision: bf16 native on the 48GB HPC GPU; 4-bit NF4 only if requested (or auto on a small GPU).
    if quant_mode == "4bit" or (quant_mode == "auto" and 0 < vram_total_gb < 20.0 and has_bnb):
        from transformers import BitsAndBytesConfig
        bnb_config = BitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_quant_type="nf4",
            bnb_4bit_use_double_quant=True,
            bnb_4bit_compute_dtype=torch.bfloat16 if bf16_ok else torch.float16,
            # same skip list as modeling.load_model: keep vision tower and lm_head in full precision
            llm_int8_skip_modules=["visual", "lm_head"] if is_vl else ["lm_head"],
        )
        load_kwargs = {
            "quantization_config": bnb_config,
            "device_map": {"": 0},
            "low_cpu_mem_usage": True,
        }
        deployment_tag = "GPU (4-bit NF4)"
    elif torch.cuda.is_available():
        target_dtype = torch.float16 if (quant_mode == "fp16" or not bf16_ok) else torch.bfloat16
        load_kwargs = {
            "torch_dtype": target_dtype,
            "device_map": {"": 0},
            "low_cpu_mem_usage": True,
        }
        deployment_tag = f"HPC GPU ({'bf16' if target_dtype == torch.bfloat16 else 'fp16'})"
    else:
        load_kwargs = {
            "torch_dtype": torch.float32,
            "device_map": "cpu",
            "low_cpu_mem_usage": True,
        }
        deployment_tag = "CPU"

    print(f"Deployment Precision: {deployment_tag}", flush=True)

    # Tokenizer exactly as in training (modeling.load_tokenizer)
    tok = load_tokenizer(str(base_model_path))

    try:
        model = AutoCls.from_pretrained(str(base_model_path), **load_kwargs)
    except TypeError:
        # Fallback for older transformers signature
        if "torch_dtype" in load_kwargs:
            load_kwargs["dtype"] = load_kwargs.pop("torch_dtype")
        model = AutoCls.from_pretrained(str(base_model_path), **load_kwargs)

    if adapter_path:
        from peft import PeftModel
        print(f"Attaching Fine-Tuned LoRA Adapter from: {adapter_path}", flush=True)
        model = PeftModel.from_pretrained(model, str(adapter_path))

    model.eval()
    device = "cuda:0" if torch.cuda.is_available() else "cpu"

    # Probe once whether text-only VL forwards need mm_token_type_ids (same as train.py).
    loss_enabled = True
    try:
        probe_text_only(model, tok)
    except Exception as e:  # noqa: BLE001
        loss_enabled = False
        print(f"[ERROR] probe_text_only failed ({e}); eval loss/perplexity will be unavailable.", flush=True)

    # Generation settings
    if decoding == "sample":
        gen_kwargs = dict(do_sample=True, temperature=0.2, top_p=0.9, repetition_penalty=1.1)
        from transformers import set_seed
        set_seed(seed)
    else:
        gen_kwargs = dict(do_sample=False, temperature=None, top_p=None, top_k=None, repetition_penalty=1.0)
    eos = getattr(model.generation_config, "eos_token_id", None)
    eos_ids = set(eos if isinstance(eos, (list, tuple)) else ([eos] if eos is not None else []))
    eos_ids.add(tok.convert_tokens_to_ids(IM_END))
    print(f"Decoding: {decoding} {gen_kwargs} | max_new_tokens={max_gen_tokens}", flush=True)

    loss_sum, loss_tok = 0.0, 0
    n_loss_ok = n_loss_failed = 0
    scored = []
    gen_times, gen_tokens = [], []
    n_cap_hit = 0
    sample_records = []

    prompts, golds = [], []
    for idx, s in enumerate(tqdm(samples, desc=f"Loss {label}")):
        user_prompt = s["messages"][0]["content"]
        gold_answer = s["messages"][1]["content"].strip()
        prompt_text = chat_prompt_text(tok, user_prompt)
        p_ids = tok(prompt_text, add_special_tokens=False)["input_ids"]
        prompts.append(prompt_text)
        golds.append(gold_answer)

        # 1. Teacher-forced loss on the gold answer, built exactly like training examples.
        if not loss_enabled:
            n_loss_failed += 1
        else:
            try:
                a_ids = tok(gold_answer + IM_END, add_special_tokens=False)["input_ids"]
                ids = torch.tensor([p_ids + a_ids], dtype=torch.long, device=device)
                labels = ids.clone()
                labels[:, :len(p_ids)] = -100
                batch = add_mm_ids({"input_ids": ids, "attention_mask": torch.ones_like(ids), "labels": labels})
                with torch.no_grad():
                    loss_val = float(model(**batch).loss.item())
                if math.isnan(loss_val) or math.isinf(loss_val):
                    raise ValueError(f"non-finite loss {loss_val}")
                loss_sum += loss_val * len(a_ids)   # token-weighted
                loss_tok += len(a_ids)
                n_loss_ok += 1
            except Exception as e:  # noqa: BLE001
                n_loss_failed += 1
                if n_loss_failed <= MAX_FAILURE_PRINTS:
                    print(f"[WARN] loss failed on sample {idx}: {type(e).__name__}: {e}", flush=True)
                if torch.cuda.is_available():
                    torch.cuda.empty_cache()

    # 2. Auto-regressive generation, batched. Left padding so every row ends at the same position;
    # prompts are length-sorted to keep padding small. No add_mm_ids (see earlier note: prompt-length
    # mm_token_type_ids can mismatch the growing sequence in generate()).
    n = len(samples)
    preds, n_new_tok = [""] * n, [0] * n
    order = sorted(range(n), key=lambda i: len(prompts[i]))
    tok.padding_side = "left"
    for b0 in tqdm(range(0, n, gen_batch_size), desc=f"Generate {label} (batch {gen_batch_size})"):
        idxs = order[b0:b0 + gen_batch_size]
        enc = tok([prompts[i] for i in idxs], add_special_tokens=False, return_tensors="pt", padding=True)
        inputs = {k: v.to(device) for k, v in enc.items()}
        t0 = time.time()
        with torch.no_grad():
            gen_out = model.generate(
                **inputs,
                max_new_tokens=max_gen_tokens,
                pad_token_id=tok.pad_token_id,
                **gen_kwargs,
            )
        elapsed = time.time() - t0
        plen = inputs["input_ids"].shape[1]
        for row, i in enumerate(idxs):
            new = gen_out[row][plen:].tolist()
            end = next((j for j, t in enumerate(new) if t in eos_ids), None)
            if end is None:
                kept = new
                if len(new) >= max_gen_tokens:
                    n_cap_hit += 1
            else:
                kept = new[:end + 1]
            preds[i] = tok.decode(kept, skip_special_tokens=True).strip()
            n_new_tok[i] = len(kept)
            # per-sample amortised time, so tokens_per_sec = aggregate throughput at this batch size
            gen_times.append(elapsed / len(idxs))
            gen_tokens.append(len(kept))

    # 3. Metrics (original order)
    for i in range(n):
        scored.append(score_sample(golds[i], preds[i]))
        if i < 3:
            sample_records.append({
                "prompt": samples[i]["messages"][0]["content"][:250],
                "gold": golds[i][:300],
                "predicted": preds[i][:300],
            })
    if predictions_path is not None:
        predictions_path.parent.mkdir(parents=True, exist_ok=True)
        with open(predictions_path, "w", encoding="utf-8") as f:
            for i in range(n):
                f.write(json.dumps({"i": i, "source": samples[i].get("source"), "gold": golds[i],
                                    "pred": preds[i], "new_tokens": n_new_tok[i]}, ensure_ascii=False) + "\n")

    if n_loss_failed:
        print(f"[WARN] {label}: loss failed on {n_loss_failed}/{len(samples)} samples", flush=True)
    mean_loss = (loss_sum / loss_tok) if loss_tok else None
    perplexity = (math.exp(mean_loss) if mean_loss < 700 else float("inf")) if mean_loss is not None else None
    peak_vram = round(torch.cuda.max_memory_allocated() / (1024**3), 2) if torch.cuda.is_available() else 0.0

    # Clean unload to prevent VRAM accumulation
    del model
    del tok
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
    gc.collect()

    return _finish_result(label, deployment_tag, scored, gen_times, gen_tokens, n_cap_hit, len(samples), sample_records, {
        "eval_loss": _r(mean_loss, 4),
        "perplexity": _r(perplexity),
        "n_loss_ok": n_loss_ok,
        "n_loss_failed": n_loss_failed,
        "n_failed": 0,
        "peak_vram_gib": peak_vram,
    })


# ======================================================================
# Cloud Gemini Evaluator (Direct REST API)
# ======================================================================
def call_gemini(prompt: str, api_key: str, model_id: str, max_tokens: int, temperature: float,
                attempts: int = 4, timeout: int = 60) -> dict | None:
    """One generateContent call with exponential backoff on timeouts, 429 and 5xx.
    Returns {"text", "tokens", "tokens_estimated", "hit_cap", "latency"} or None on failure.
    The API key is sent in a header (never in the URL, so it cannot leak into logs/errors)."""
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_id}:generateContent"
    headers = {"Content-Type": "application/json", "x-goog-api-key": api_key}
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "maxOutputTokens": max_tokens,
            "temperature": temperature,
            "thinkingConfig": {"thinkingBudget": 0},
        },
    }
    body = json.dumps(payload).encode("utf-8")
    for attempt in range(attempts):
        last = attempt == attempts - 1
        t0 = time.time()
        try:
            req = urllib.request.Request(url, data=body, headers=headers, method="POST")
            with urllib.request.urlopen(req, timeout=timeout) as response:
                res = json.loads(response.read().decode("utf-8"))
            latency = time.time() - t0
            cands = res.get("candidates") or []
            parts = (cands[0].get("content") or {}).get("parts") or [] if cands else []
            text = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
            if not text:
                reason = (cands[0].get("finishReason") if cands else None) or (res.get("promptFeedback") or {}).get("blockReason")
                print(f"[Gemini] empty response (reason: {reason})", flush=True)
                return None
            n_tok = (res.get("usageMetadata") or {}).get("candidatesTokenCount")
            return {
                "text": text,
                "tokens": n_tok if n_tok is not None else len(text.split()) * 1.3,
                "tokens_estimated": n_tok is None,
                "hit_cap": cands[0].get("finishReason") == "MAX_TOKENS",
                "latency": latency,
            }
        except urllib.error.HTTPError as e:
            retryable = e.code == 429 or 500 <= e.code < 600
            print(f"[Gemini] HTTP {e.code} (attempt {attempt + 1}/{attempts})", flush=True)
            if not retryable or last:
                return None
        except (urllib.error.URLError, socket.timeout, TimeoutError, ConnectionError) as e:
            print(f"[Gemini] {type(e).__name__}: {e} (attempt {attempt + 1}/{attempts})", flush=True)
            if last:
                return None
        except ValueError as e:  # malformed JSON
            print(f"[Gemini] bad response: {e}", flush=True)
            return None
        time.sleep(2 ** attempt)
    return None


def evaluate_gemini_model(
    label: str,
    samples: list[dict],
    max_gen_tokens: int = 768,
    model_id: str = "gemini-3.7-flash",
    decoding: str = "greedy",
) -> dict | None:
    api_key = os.getenv("GEMINI_API_KEY") or GEMINI_API_KEY
    if not api_key or api_key.strip() == "":
        print("Notice: No GEMINI_API_KEY configured. Skipping Cloud Gemini evaluation.", flush=True)
        return None

    print(f"\n" + "=" * 80, flush=True)
    print(f"Evaluating: {label} (Google Cloud REST API, model id: {model_id})", flush=True)
    print("=" * 80, flush=True)

    temperature = 0.2 if decoding == "sample" else 0.0
    scored = []
    gen_times, gen_tokens = [], []
    n_cap_hit = n_failed = n_est = 0
    sample_records = []

    for idx, s in enumerate(tqdm(samples, desc=f"Eval {label}")):
        user_prompt = s["messages"][0]["content"]
        gold_answer = s["messages"][1]["content"].strip()

        out = call_gemini(user_prompt, api_key, model_id, max_gen_tokens, temperature)
        if out is None:
            n_failed += 1   # excluded from every metric mean
            pred_text = "[API FAILURE - excluded from metrics]"
        else:
            pred_text = out["text"]
            gen_times.append(out["latency"])
            gen_tokens.append(out["tokens"])
            n_est += int(out["tokens_estimated"])
            n_cap_hit += int(out["hit_cap"])
            scored.append(score_sample(gold_answer, pred_text))

        if idx < 3:
            sample_records.append({
                "prompt": user_prompt[:250],
                "gold": gold_answer[:300],
                "predicted": pred_text[:300],
            })
        time.sleep(0.3)

    print(f"[Gemini] scored {len(scored)}/{len(samples)} samples ({n_failed} failed)", flush=True)
    if not scored:
        print("[ERROR] All Gemini calls failed; no results recorded.", flush=True)
        return None

    return _finish_result(label, "Cloud API (Zero VRAM)", scored, gen_times, gen_tokens, n_cap_hit, len(scored), sample_records, {
        "eval_loss": "N/A (API)",
        "perplexity": "N/A (API)",
        "n_samples": len(samples),
        "n_failed": n_failed,
        "tokens_estimated": n_est > 0,
        "n_tokens_estimated": n_est,
        "peak_vram_gib": 0.0,
    })


# ======================================================================
# Test-data selection
# ======================================================================
def load_jsonl(path: Path) -> list[dict]:
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]

_WRAPPER_RE = re.compile(r"###\s*(?:instruction|input|response)\s*:", re.IGNORECASE)

def normalize_prompt(text: str) -> str:
    """Overlap-check key: lowercase, drop '### Instruction:/Input:/Response:' wrappers,
    collapse every run of non-alphanumeric characters to a single space."""
    t = _WRAPPER_RE.sub(" ", text.lower())
    return re.sub(r"[\W_]+", " ", t).strip()

def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()

def select_samples(args) -> tuple[list[dict], dict]:
    """Returns (samples, info). Exits with an error if the data file is missing."""
    if args.test_data:
        data_path, skip, mode = Path(args.test_data), 0, "test"
    else:
        data_path = Path(args.val_data or str(THIS_DIR / "data" / "val.jsonl"))
        skip, mode = args.skip_first, "val (legacy)"
        print(f"[WARN] --test-data not given: falling back to the legacy --val-data file and skipping its first "
              f"{skip} rows (the early-stopping slice of the old runs). Prefer --test-data with a held-out test set.", flush=True)
    if not data_path.exists():
        sys.exit(f"Error: evaluation data file not found: {data_path}")

    print(f"\n[INFO] Loading evaluation questions from: {data_path}", flush=True)
    rows = load_jsonl(data_path)
    n_file = len(rows)
    rows = rows[skip:]

    # Overlap check against the train file (normalised prompts)
    if args.train_data:
        train_path = Path(args.train_data)
        if not train_path.exists():
            sys.exit(f"Error: --train-data file not found: {train_path}")
    else:
        train_path = data_path.parent / "train.jsonl"
        if not train_path.exists():
            train_path = None

    removed = None
    if train_path is not None:
        train_keys = {normalize_prompt(r["messages"][0]["content"]) for r in load_jsonl(train_path)}
        kept = [r for r in rows if normalize_prompt(r["messages"][0]["content"]) not in train_keys]
        removed = len(rows) - len(kept)
        rows = kept
        print(f"[OK] Overlap check vs {train_path}: removed {removed} test prompts that also occur in train "
              f"(normalised match); {len(rows)} remain.", flush=True)
    else:
        print("!" * 80, flush=True)
        print("[WARN] NO TRAIN FILE FOUND - train/test overlap was NOT checked. Pass --train-data. "
              "Results may be contaminated.", flush=True)
        print("!" * 80, flush=True)

    samples = rows[: args.num_samples]
    sources = dict(Counter(s.get("source", "?") for s in samples))
    info = {
        "mode": mode,
        "path": str(data_path),
        "sha256": file_sha256(data_path),
        "rows_in_file": n_file,
        "skip_first": skip,
        "train_path": str(train_path) if train_path else None,
        "overlap_removed": removed,
        "n_selected": len(samples),
        "sources": sources,
    }
    print(f"[OK] Selected {len(samples)} questions (per-source: {sources}).\n", flush=True)
    return samples, info


# ======================================================================
# Report helpers
# ======================================================================
MATCH_KEYS = ["n_samples", "test_data_sha256", "skip_first", "decoding", "max_gen_tokens", "quant", "seed",
              "gen_batch_size"]

def settings_match(old: dict | None, cur: dict) -> bool:
    """Is an old entry's run settings compatible with the current run? (paths may differ per model.)"""
    if not isinstance(old, dict):
        return False
    for k in MATCH_KEYS:
        if k == "quant" and old.get("quant") is None:      # API model: no local quantisation
            continue
        if k == "seed" and cur.get("decoding") != "sample":  # seed is irrelevant for greedy decoding
            continue
        if old.get(k) != cur.get(k):
            return False
    return True

def fmt_val(v, suffix=""):
    if v is None:
        return "N/A"
    if isinstance(v, (int, float)):
        return f"{v}{suffix}"
    return str(v)

MODEL_SPECS = [
    # key, label, base size tag, adapter key
    ("4b_base", "Qwen3-VL-4B (Base)", "4B", None),
    ("4b_1ep", "Qwen3-VL-4B (1-Epoch LoRA)", "4B", "4b_1ep"),
    ("4b_ft", "Qwen3-VL-4B (2-Epoch LoRA)", "4B", "4b_ft"),
    ("4b_4ep", "Qwen3-VL-4B (4-Epoch LoRA)", "4B", "4b_4ep"),
    ("8b_base", "Qwen3-VL-8B (Base)", "8B", None),
    ("8b_ft", "Qwen3-VL-8B (Fine-Tuned)", "8B", "8b_ft"),
]


# ======================================================================
# Main CLI & Benchmark Runner
# ======================================================================
def main():
    ap = argparse.ArgumentParser(description="Master Unified Indian Legal Evaluation Benchmark for HPC Cluster & Local GPU")
    ap.add_argument("--test-data", default=None,
                    help="Held-out test jsonl (e.g. data/v2/test.jsonl). First --num-samples rows are used (file is pre-shuffled).")
    ap.add_argument("--train-data", default=None,
                    help="Train jsonl for the normalised prompt-overlap check (default: train.jsonl next to the test/val file).")
    ap.add_argument("--val-data", default=None,
                    help="LEGACY validation jsonl (default to_finetune/data/val.jsonl); used only without --test-data. "
                         "Its first --skip-first rows are skipped (early-stopping slice).")
    ap.add_argument("--skip-first", type=int, default=400,
                    help="Rows to skip at the start of --val-data (legacy mode only; default 400)")
    ap.add_argument("--num-samples", type=int, default=100, help="Number of evaluation samples (default 100)")
    ap.add_argument("--max-gen-tokens", type=int, default=768)
    ap.add_argument("--decoding", choices=["greedy", "sample"], default="greedy",
                    help="greedy (default, deterministic) or sample (temperature 0.2, top_p 0.9, repetition_penalty 1.1 = deployed app)")
    ap.add_argument("--seed", type=int, default=42, help="Seed for --decoding sample (default 42)")
    ap.add_argument("--quant", choices=["auto", "4bit", "bf16", "fp16", "none"], default="auto",
                    help="Quantization mode (auto -> bf16 on big GPUs, 4bit below 20GB; 'none' = bf16/fp16, no quantisation)")
    ap.add_argument("--models", nargs="+", default=["all"],
                    help="Models to evaluate: 'all', 'none' (only --extra-model) or subset of ['4b_base', '4b_1ep', '4b_ft', '4b_4ep', '8b_base', '8b_ft', 'gemini']")
    ap.add_argument("--gemini-model", default="gemini-3.7-flash", help="Gemini model id (default gemini-3.7-flash)")
    ap.add_argument("--base-model-4b", default=None, help="Explicit path to Qwen3-VL-4B base model")
    ap.add_argument("--base-model-8b", default=None, help="Explicit path to Qwen3-VL-8B base model")
    ap.add_argument("--adapter-4b-1ep", default=None, help="Explicit path to 4B 1-epoch adapter")
    ap.add_argument("--adapter-4b-2ep", default=None, help="Explicit path to 4B 2-epoch adapter")
    ap.add_argument("--adapter-4b-4ep", default=None, help="Explicit path to 4B 4-epoch adapter")
    ap.add_argument("--adapter-8b-2ep", default=None, help="Explicit path to 8B 2-epoch adapter")
    ap.add_argument("--gen-batch-size", type=int, default=1,
                    help="Prompts generated together (left-padded). 1 = old behaviour; 8 is ~5x faster on one GPU.")
    ap.add_argument("--extra-model", action="append", default=[], metavar="LABEL=SIZE:ADAPTER",
                    help="Evaluate any adapter, e.g. 'Qwen3-VL-4B v2 (1ep, lr 1e-4, r32)=4B:/path/final_adapter'. Repeatable.")
    ap.add_argument("--out-dir", default=str(THIS_DIR / "evaluation_report"),
                    help="Output report directory (default: to_finetune/evaluation_report)")
    ap.add_argument("--dry-run", action="store_true",
                    help="Select samples, run the overlap check, print counts and settings, then exit without loading any model")
    args = ap.parse_args()

    out_path = Path(args.out_dir)

    # 1. Test data
    samples, data_info = select_samples(args)
    if not samples:
        sys.exit("Error: no evaluation samples left after filtering.")

    common_settings = {
        "n_samples": len(samples),
        "test_data_path": data_info["path"],
        "test_data_sha256": data_info["sha256"],
        "skip_first": data_info["skip_first"],
        "train_data_path": data_info["train_path"],
        "overlap_removed": data_info["overlap_removed"],
        "decoding": args.decoding,
        "max_gen_tokens": args.max_gen_tokens,
        "seed": args.seed if args.decoding == "sample" else None,
        "gen_batch_size": args.gen_batch_size,
    }
    if args.decoding == "sample":
        common_settings["sampling"] = {"temperature": 0.2, "top_p": 0.9, "repetition_penalty": 1.1}
    cur_cmp = dict(common_settings, quant=args.quant)

    # 2. Resolve models & adapters
    eval_all = "all" in args.models and "none" not in args.models
    p_base = {"4B": resolve_base_model_path("4B", args.base_model_4b),
              "8B": resolve_base_model_path("8B", args.base_model_8b)}
    p_ad = {
        "4b_1ep": resolve_adapter_path("4b_1ep", args.adapter_4b_1ep),
        "4b_ft": resolve_adapter_path("4b", args.adapter_4b_2ep),
        "4b_4ep": resolve_adapter_path("4b_4ep", args.adapter_4b_4ep),
        "8b_ft": resolve_adapter_path("8b", args.adapter_8b_2ep),
    }
    declared = {k: check_adapter_base(k, v, "4B" if k.startswith("4b") else "8B") for k, v in p_ad.items() if v}
    extras = []
    for n_ex, spec in enumerate(args.extra_model):
        if "=" not in spec or ":" not in spec.split("=", 1)[1]:
            sys.exit(f"Error: --extra-model must be LABEL=SIZE:ADAPTER_PATH, got {spec!r}")
        ex_label, rest = spec.split("=", 1)
        ex_size, ex_path = rest.split(":", 1)
        ex_size = ex_size.strip().upper()
        if ex_size not in ("4B", "8B"):
            sys.exit(f"Error: --extra-model size must be 4B or 8B, got {ex_size!r}")
        ex_key = f"extra{n_ex}"
        ex_ad = resolve_adapter_path(ex_key, ex_path.strip())
        declared[ex_key] = check_adapter_base(ex_key, ex_ad, ex_size)
        extras.append((ex_key, ex_label.strip(), ex_size, ex_ad))

    print("=" * 80)
    print("RESOLVED MODEL ASSETS DIAGNOSTIC:")
    for tag in ("4B", "8B"):
        print(f"  * Base {tag} Model:           {p_base[tag] or '[NOT FOUND]'}")
    for k, v in p_ad.items():
        print(f"  * Adapter {k:<8}:         {v or '[NOT FOUND]'}"
              + (f"   (trained on: {declared.get(k)})" if v else ""))
    print(f"  * Cloud Gemini ({args.gemini_model}): {'REQUESTED' if ('gemini' in args.models and not eval_all) else 'OMITTED'}")
    print("=" * 80 + "\n")

    to_run = []
    for key, label, size, ad_key in MODEL_SPECS:
        if not (eval_all or key in args.models):
            continue
        base, ad = p_base[size], (p_ad[ad_key] if ad_key else None)
        missing = [n for n, ok in (("base " + size, base), ("adapter " + ad_key if ad_key else "", ad if ad_key else True)) if not ok]
        if missing:
            msg = f"{label}: could not resolve {', '.join(missing)}"
            if eval_all or args.dry_run:
                print(f"[WARN] {msg} - skipped.", flush=True)
                continue
            sys.exit(f"Error: {msg}. Pass an explicit path.")
        to_run.append((key, label, base, ad, ad_key))
    for ex_key, ex_label, ex_size, ex_ad in extras:
        if not p_base[ex_size]:
            sys.exit(f"Error: {ex_label}: base {ex_size} model not found. Pass --base-model-{ex_size.lower()}.")
        to_run.append((ex_key, ex_label, p_base[ex_size], ex_ad, ex_key))
    run_gemini = "gemini" in args.models and not eval_all  # excluded from 'all': air-gapped cluster nodes

    print("RUN SETTINGS:")
    for k, v in cur_cmp.items():
        print(f"  {k}: {v}")
    print(f"  models: {[t[1] for t in to_run] + (['Gemini ' + args.gemini_model] if run_gemini else [])}")

    if args.dry_run:
        print(f"\n[DRY-RUN] {len(samples)} samples selected from {data_info['rows_in_file']} rows "
              f"(skipped first {data_info['skip_first']}, overlap removed: {data_info['overlap_removed']}). "
              f"Per-source: {data_info['sources']}. No model loaded; exiting.")
        return

    out_path.mkdir(parents=True, exist_ok=True)
    results = []

    def stamp(r, base=None, adapter=None, quant=None, extra=None):
        st = dict(common_settings, quant=quant, resolved_base_path=str(base) if base else None,
                  resolved_adapter_path=str(adapter) if adapter else None)
        if adapter:
            st["adapter_declared_base"] = declared.get(extra)
        r["settings"] = st
        return r

    for key, label, base, ad, ad_key in to_run:
        slug = re.sub(r"[^A-Za-z0-9]+", "_", label).strip("_")
        r = evaluate_local_model(label, base, ad, samples, args.max_gen_tokens, args.quant, args.decoding, args.seed,
                                 gen_batch_size=args.gen_batch_size,
                                 predictions_path=out_path / "predictions" / f"{slug}.jsonl")
        results.append(stamp(r, base, ad, args.quant, ad_key))

    if run_gemini:
        g_label = "Gemini 3.7 Flash" if args.gemini_model == "gemini-3.7-flash" else f"Gemini ({args.gemini_model})"
        r_gem = evaluate_gemini_model(g_label, samples, args.max_gen_tokens, args.gemini_model, args.decoding)
        if r_gem:
            r_gem = stamp(r_gem, quant=None)
            r_gem["settings"]["gemini_model"] = args.gemini_model
            results.append(r_gem)

    if not results:
        sys.exit("No models were evaluated. Please check model paths or flags.")

    # ------------------------------------------------------------------
    # Save Results & Reports (merge only runs with identical settings)
    # ------------------------------------------------------------------
    json_file = out_path / "evaluation_report.json"
    prev_current, older_runs = {}, []
    if json_file.exists():
        try:
            prev = json.loads(json_file.read_text(encoding="utf-8"))
            if isinstance(prev, list):                       # legacy format: no settings recorded
                prev_entries, prev_older = prev, []
            else:
                prev_entries, prev_older = prev.get("results", []), prev.get("older_runs", [])
            older_runs.extend(prev_older)
            for item in prev_entries:
                if not (isinstance(item, dict) and "label" in item):
                    continue
                if settings_match(item.get("settings"), cur_cmp):
                    prev_current[item["label"]] = item
                else:
                    print(f"[WARN] Existing result '{item['label']}' was produced with different/unknown settings; "
                          f"NOT merged into the main tables (moved to 'older runs').", flush=True)
                    older_runs.append(item)
        except Exception as e:
            print(f"[Notice] Could not read existing json for merging: {e}")

    all_results = dict(prev_current)
    for r in results:
        all_results[r["label"]] = r

    model_order = [s[1] for s in MODEL_SPECS] + ["Gemini 3.7 Flash"]
    sorted_results = [all_results[m] for m in model_order if m in all_results]
    sorted_results += [v for k, v in all_results.items() if k not in model_order]
    results = sorted_results

    seen, dedup_older = set(), []
    for o in older_runs:
        sig = (o.get("label"), json.dumps(o.get("settings"), sort_keys=True, default=str))
        if sig not in seen:
            seen.add(sig)
            dedup_older.append(o)

    with open(json_file, "w", encoding="utf-8") as f:
        json.dump({"settings": common_settings, "results": results, "older_runs": dedup_older}, f, indent=2)

    def pct(v):
        return fmt_val(v, "%")

    ov = data_info["overlap_removed"]
    overlap_txt = (f"{ov} prompts overlapping the train set removed (normalised match vs `{data_info['train_path']}`)"
                   if ov is not None else "**train overlap NOT checked (no train file)**")
    md = "# Master Benchmark Report: Legal Models Comparison\n\n"
    md += (f"- **Evaluated on:** {len(samples)} questions from `{data_info['path']}` "
           f"(mode: {data_info['mode']}; sha256 `{data_info['sha256'][:16]}...`; skipped first {data_info['skip_first']} rows)\n")
    md += f"- **Sources:** {data_info['sources']}\n"
    md += f"- **Train overlap:** {overlap_txt}\n"
    md += (f"- **Decoding:** {args.decoding}"
           + (f" (seed {args.seed}, temperature 0.2, top_p 0.9, repetition_penalty 1.1)" if args.decoding == "sample" else " (do_sample=False)")
           + f" | max new tokens: {args.max_gen_tokens} | quant: {args.quant}\n")
    md += "- **BLEU** is corpus-level; **citation metrics** average only over items whose gold answer has citations.\n"
    md += f"- **Execution Node:** {os.environ.get('HOSTNAME', 'Local/Cluster')} | Generated at: {time.strftime('%Y-%m-%d %H:%M:%S')}\n\n"

    md += "## Table 1: Model Accuracy & Legal Specialization Metrics\n\n"
    md += "| Model | Deployment | Perplexity (PPL) ↓ | Eval Loss ↓ | ROUGE-2 (Bigram) ↑ | BLEU-4 ↑ | Citation Recall ↑ | Citation F1 ↑ | Legal Terminology ↑ |\n"
    md += "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |\n"
    for r in results:
        md += (f"| **{r['label']}** | {r['type']} | **{fmt_val(r.get('perplexity'))}** | {fmt_val(r.get('eval_loss'))} | "
               f"**{pct(r.get('rouge_2'))}** | **{fmt_val(r.get('bleu_4'))}** | "
               f"**{pct(r.get('citation_recall'))}** | {pct(r.get('citation_f1'))} | {pct(r.get('legal_terminology_density'))} |\n")

    md += "\n\n## Table 2: Lexical Overlap, Latency & VRAM Efficiency\n\n"
    md += "| Model | Deployment | ROUGE-1 ↑ | ROUGE-L ↑ | BLEU-1 ↑ | BLEU-2 ↑ | Throughput (tok/s) ↑ | Latency (s) ↓ | Peak GPU VRAM |\n"
    md += "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |\n"
    for r in results:
        md += (f"| **{r['label']}** | {r['type']} | {pct(r.get('rouge_1'))} | {pct(r.get('rouge_l'))} | "
               f"{fmt_val(r.get('bleu_1'))} | {fmt_val(r.get('bleu_2'))} | {fmt_val(r.get('tokens_per_sec'))} tok/s | "
               f"{fmt_val(r.get('avg_latency_sec'))}s | **{fmt_val(r.get('peak_vram_gib'))} GB** |\n")

    md += "\n\n## Table 3: Run Integrity\n\n"
    md += "| Model | Samples | Scored | Failed (API) | Loss OK / Failed | Hit token cap | Citation-applicable | Tokens estimated |\n"
    md += "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |\n"
    for r in results:
        loss_cell = f"{r['n_loss_ok']} / {r['n_loss_failed']}" if "n_loss_ok" in r else "N/A"
        md += (f"| **{r['label']}** | {fmt_val(r.get('n_samples'))} | {fmt_val(r.get('n_scored'))} | {fmt_val(r.get('n_failed'))} | "
               f"{loss_cell} | {pct(r.get('cap_hit_rate'))} | {fmt_val(r.get('n_citation_applicable'))} | "
               f"{'yes (word estimate)' if r.get('tokens_estimated') else 'no'} |\n")

    md += "\n\n## Resolved Models (this run)\n\n"
    for r in results:
        st = r.get("settings") or {}
        md += f"- **{r['label']}**: base `{st.get('resolved_base_path')}`, adapter `{st.get('resolved_adapter_path')}`\n"

    if dedup_older:
        md += "\n\n## Older Runs (different settings - NOT comparable with the tables above)\n\n"
        md += "| Model | n | decoding | max tokens | quant | PPL | ROUGE-2 | BLEU-4 |\n| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |\n"
        for o in dedup_older:
            st = o.get("settings") or {}
            md += (f"| {o.get('label')} | {st.get('n_samples', '?')} | {st.get('decoding', '?')} | {st.get('max_gen_tokens', '?')} | "
                   f"{st.get('quant', '?')} | {fmt_val(o.get('perplexity'))} | {fmt_val(o.get('rouge_2'))} | {fmt_val(o.get('bleu_4'))} |\n")

    md += "\n\n## Side-by-Side Qualitative Sample Comparisons\n\n"
    for i in range(min(3, len(results[0].get("samples", [])))):
        md += f"### Test Sample {i+1}:\n"
        md += f"**User Query:**\n> {results[0]['samples'][i]['prompt']}\n\n"
        md += f"**Gold Reference:**\n> {results[0]['samples'][i]['gold']}\n\n"
        for r in results:
            pred_text = r['samples'][i]['predicted'] if (r.get('samples') and i < len(r['samples'])) else "[Prediction not recorded]"
            md += f"**{r['label']} Output:**\n> {pred_text}\n\n"
        md += "---\n\n"

    md_file = out_path / "evaluation_report.md"
    md_file.write_text(md, encoding="utf-8")

    summary_file = out_path / "evaluation_summary.md"
    with open(summary_file, "w", encoding="utf-8") as f:
        f.write("# Quick Benchmark Summary\n\n")
        f.write(f"{len(samples)} questions, `{data_info['path']}`, decoding={args.decoding}, max_new_tokens={args.max_gen_tokens}\n\n")
        f.write("| Model | Perplexity ↓ | ROUGE-2 ↑ | BLEU-4 ↑ | Citation Recall ↑ | Speed (tok/s) ↑ | Peak VRAM |\n")
        f.write("| :--- | :---: | :---: | :---: | :---: | :---: | :---: |\n")
        for r in results:
            f.write(f"| **{r['label']}** | {fmt_val(r.get('perplexity'))} | {pct(r.get('rouge_2'))} | {fmt_val(r.get('bleu_4'))} | "
                    f"{pct(r.get('citation_recall'))} | {fmt_val(r.get('tokens_per_sec'))} | {fmt_val(r.get('peak_vram_gib'))} GB |\n")

    print("\n" + "=" * 115)
    print(f"MASTER LEGAL EVALUATION BENCHMARK ({len(samples)} Questions)")
    print("=" * 115)
    print(f"{'Model':<28} {'PPL ↓':<9} {'Loss ↓':<9} {'ROUGE-2':<10} {'BLEU-4':<9} {'CitRec':<9} {'Legal %':<9} {'Speed':<10} {'Peak VRAM'}")
    print("-" * 115)
    for r in results:
        print(f"{r['label']:<28} {fmt_val(r.get('perplexity')):<9} {fmt_val(r.get('eval_loss')):<9} {fmt_val(r.get('rouge_2')):<10} "
              f"{fmt_val(r.get('bleu_4')):<9} {fmt_val(r.get('citation_recall')):<9} {fmt_val(r.get('legal_terminology_density')):<9} "
              f"{fmt_val(r.get('tokens_per_sec')) + ' t/s':<10} {fmt_val(r.get('peak_vram_gib'))} GB")
    print("=" * 115)
    print(f"\n[REPORT] Markdown report written to: {md_file}")
    print(f"[REPORT] Summary report written to:  {summary_file}")
    print(f"[DATA]   JSON metrics written to:     {json_file}\n")


if __name__ == "__main__":
    main()
