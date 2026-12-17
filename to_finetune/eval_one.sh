#!/bin/bash
# =====================================================================================================
# Evaluate ONE model on the full v2 test set. Called from a small per-model Slurm wrapper that exports:
#   EVAL_LABEL    label in the report, e.g. "Qwen3-VL-4B v2 (1ep, lr 1e-4, r32)"
#   EVAL_SIZE     4B | 8B
#   EVAL_ADAPTER  path to final_adapter, or "base" for the plain base model
#   EVAL_SELF     path of the wrapper script (used to re-queue itself)
# Optional: EVAL_OUT (report dir), EVAL_BATCH (default 8), EVAL_N (default 603), EVAL_RETRY (internal).
#
# All per-model jobs share one report dir and run one at a time (--dependency=singleton on a shared job
# name), so the evaluate_cluster.py merge into evaluation_report.json/.md never races.
# If the adapter does not exist yet (its training job is still running or rolled over into a continuation
# job), this job re-queues itself to start again in an hour instead of failing.
# =====================================================================================================
set -uo pipefail
cd "${SLURM_SUBMIT_DIR:-$(dirname "$0")}"

EVAL_OUT="${EVAL_OUT:-$HOME/to_finetune_v2/eval_v2_full}"
EVAL_BATCH="${EVAL_BATCH:-8}"
EVAL_N="${EVAL_N:-603}"
EVAL_RETRY="${EVAL_RETRY:-0}"
MAX_RETRY=72                                            # 72 h of waiting for a training run at most

echo "Job ${SLURM_JOB_ID:-local} on $(hostname) | $EVAL_LABEL | try #$EVAL_RETRY | $(date)"

if [ "$EVAL_ADAPTER" != "base" ] && [ ! -f "$EVAL_ADAPTER/adapter_config.json" ]; then
  RUN_DIR="$(dirname "$EVAL_ADAPTER")"
  STATUS="$(python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['status'])" "$RUN_DIR/progress.json" 2>/dev/null || echo missing)"
  echo "Adapter not ready ($EVAL_ADAPTER), training status: $STATUS"
  if [ "$STATUS" == "failed" ]; then
    echo "Training failed: not waiting." >&2; exit 3
  fi
  if [ "$EVAL_RETRY" -ge "$MAX_RETRY" ]; then
    echo "Gave up after $MAX_RETRY retries." >&2; exit 4
  fi
  # --dependency on the command line replaces the wrapper's afterok list (those jobs may be purged by now)
  sbatch --begin=now+60minutes --dependency=singleton --export=ALL,EVAL_RETRY=$(( EVAL_RETRY + 1 )) "$EVAL_SELF"
  exit 0
fi

module load python
source "$HOME/envs/legal-ft/bin/activate"
export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 TOKENIZERS_PARALLELISM=false
export OMP_NUM_THREADS="${SLURM_CPUS_PER_TASK:-8}" PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True
nvidia-smi -L

COMMON=(--test-data data/v2/test.jsonl --train-data data/v2/train.jsonl --num-samples "$EVAL_N"
        --max-gen-tokens 768 --decoding greedy --quant none --gen-batch-size "$EVAL_BATCH"
        --base-model-4b "/scratch/$USER/models/Qwen3-VL-4B-Instruct"
        --base-model-8b "/scratch/$USER/models/Qwen3-VL-8B-Instruct"
        --out-dir "$EVAL_OUT")
if [ "$EVAL_ADAPTER" == "base" ]; then
  SIZE_LC="$(echo "$EVAL_SIZE" | tr 'A-Z' 'a-z')"
  python3 evaluate_cluster.py "${COMMON[@]}" --models "${SIZE_LC}_base"
else
  python3 evaluate_cluster.py "${COMMON[@]}" --models none --extra-model "$EVAL_LABEL=$EVAL_SIZE:$EVAL_ADAPTER"
fi
RC=$?
echo "evaluate_cluster.py exited with $RC at $(date)"
exit $RC
