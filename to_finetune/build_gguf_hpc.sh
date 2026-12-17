#!/bin/bash
#SBATCH --job-name=build-gguf
#SBATCH --account=general
#SBATCH --qos=general
#SBATCH --partition=rtx
#SBATCH --cpus-per-task=16
#SBATCH --mem=64G
#SBATCH --time=02:00:00
#SBATCH --output=logs/%x-%j.out
#SBATCH --error=logs/%x-%j.err
# =====================================================================================================
# HPC version of scripts/build_gguf.py: merge a LoRA adapter into its Qwen3-VL base, convert to GGUF and
# quantize to Q4_K_M, on a CPU-only Slurm job. Use it when the PC lacks the ~2x model size of free RAM.
#
#   sbatch --export=ALL,SIZE=4b,ADAPTER=$HOME/legal_lora_out/legal-lora-vl-4b-v2-e2/final_adapter build_gguf_hpc.sh
#
# Output: $HOME/legal_gguf/legal-qwen3-vl-$SIZE.Q4_K_M.gguf (download it to Models/gguf/ under the same name).
#
# One-time setup ON THE LOGIN NODE (compute nodes have no internet):
#   W=/scratch/$USER/gguf_build; mkdir -p $W && cd $W
#   git clone --depth 1 --branch b11836 https://github.com/ggml-org/llama.cpp   # same version as tools/llama.cpp
#   module load python; source ~/envs/legal-ft/bin/activate
#   python -m pip install --no-deps --target $W/pytools sentencepiece           # the converter imports it
#
# Cluster quirks this works around:
#   - no system cmake: `module load cmake/4.3.2`
#   - the system assembler rejects the AVX-VNNI code gcc 15 emits for -march=native: GGML_NATIVE=OFF
#   - big writes to Lustre (/scratch, /home) fail intermittently with EFAULT ("Bad address") or
#     "N requested and 0 written": every large intermediate lives in /dev/shm, and the final copy is
#     checked against its sha256 and retried.
# =====================================================================================================
module load python cmake/4.3.2
source "$HOME/envs/legal-ft/bin/activate"
export OMP_NUM_THREADS=$SLURM_CPUS_PER_TASK
echo "Job $SLURM_JOB_ID on $(hostname) at $(date)"
set -euo pipefail

SIZE="${SIZE:?set SIZE=4b or 8b}"
ADAPTER="${ADAPTER:?set ADAPTER=<path to final_adapter>}"
case "$SIZE" in 4b) BASE_NAME=Qwen3-VL-4B-Instruct ;; 8b) BASE_NAME=Qwen3-VL-8B-Instruct ;; *) echo "SIZE must be 4b or 8b"; exit 2 ;; esac
BASE="${BASE:-/scratch/$USER/models/$BASE_NAME}"
W=/scratch/$USER/gguf_build; cd "$W"
mkdir -p "$HOME/legal_gguf"
DEST="$HOME/legal_gguf/legal-qwen3-vl-$SIZE.Q4_K_M.gguf"
T=/dev/shm/$USER-gguf-$SLURM_JOB_ID; mkdir -p "$T"
trap 'rm -rf "$T"' EXIT
echo "llama.cpp $(git -C llama.cpp log --oneline -1) | base $BASE | adapter $ADAPTER"

if [ ! -x build/bin/llama-quantize ]; then
  rm -rf build
  cmake -S llama.cpp -B build -DGGML_NATIVE=OFF -DGGML_AVX512=OFF -DGGML_AVX_VNNI=OFF -DGGML_CUDA=OFF \
        -DLLAMA_CURL=OFF -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_SERVER=OFF -DCMAKE_BUILD_TYPE=Release > cmake.log
  cmake --build build --target llama-quantize -j "$SLURM_CPUS_PER_TASK" > build.log
fi

# Same merge as scripts/build_gguf.py
python - "$BASE" "$ADAPTER" "$T/merged" <<'EOF'
import shutil, sys
from pathlib import Path
import torch
from peft import PeftModel
from transformers import AutoModelForImageTextToText
base, adapter, merged = map(Path, sys.argv[1:])
model = AutoModelForImageTextToText.from_pretrained(str(base), dtype=torch.bfloat16, device_map="cpu", low_cpu_mem_usage=True)
model = PeftModel.from_pretrained(model, str(adapter)).merge_and_unload()
model.save_pretrained(str(merged), safe_serialization=True, max_shard_size="1GB")
for f in base.iterdir():  # tokenizer / processor / template files
    if f.suffix in {".json", ".txt", ".jinja"} and f.name != "model.safetensors.index.json" and not (merged / f.name).exists():
        shutil.copy(f, merged / f.name)
print("merged OK")
EOF
PYTHONPATH="$W/llama.cpp/gguf-py:$W/pytools:${PYTHONPATH:-}" \
  python llama.cpp/convert_hf_to_gguf.py "$T/merged" --outtype f16 --outfile "$T/f16.gguf"
rm -rf "$T/merged"
build/bin/llama-quantize "$T/f16.gguf" "$T/out.gguf" Q4_K_M
rm -f "$T/f16.gguf"

SRC_SHA=$(sha256sum "$T/out.gguf" | cut -d' ' -f1); echo "sha256: $SRC_SHA"
for try in 1 2 3; do
  cp "$T/out.gguf" "$DEST.tmp" && [ "$(sha256sum "$DEST.tmp" | cut -d' ' -f1)" = "$SRC_SHA" ] && mv "$DEST.tmp" "$DEST" && break
  echo "copy attempt $try failed, retrying"; rm -f "$DEST.tmp"; sleep 5
done
[ -f "$DEST" ] || { echo "COPY FAILED"; exit 1; }
ls -la "$DEST"
echo "GGUF DONE"
