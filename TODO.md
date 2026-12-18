# TODO

Open work after the v2 fine-tuning sweep (December 2026). Results and the reasons behind each item are in
[`to_finetune/FINETUNING_INFO.md`](to_finetune/FINETUNING_INFO.md), section 10.

## Shipping the v2 model

- [ ] **Upload the new 4B GGUF to Hugging Face.** `Models/gguf/legal-qwen3-vl-4b.Q4_K_M.gguf` is the v2 2-epoch model
  (sha256 `3933e997eccf37e6a8e0763fcd947a936f0fa32b4171d2a6db14f164d878d6eb`). A copy is on the HPC at
  `~/legal_gguf/`. Until it's uploaded, `setup.sh` on a fresh machine still downloads the old 4B. Needs a Hugging Face
  token with write access:
  ```bash
  hf auth login
  hf upload ishan-jawale/indian-legal-qwen3-vl-gguf Models/gguf/legal-qwen3-vl-4b.Q4_K_M.gguf legal-qwen3-vl-4b.Q4_K_M.gguf
  ```
  Then update the Hugging Face model card (it still describes the old adapters).
- [ ] **Build an 8B GGUF from v2.** The app's 8B is still the old-data model. On the test set, `8B v2, 1 epoch, lr 1e-4`
  is as good as the 2-epoch run. `to_finetune/build_gguf_hpc.sh` supports `SIZE=8b`, but raise `--mem` to about 96G,
  because the merged model and the f16 GGUF (about 16 GB each) are held in `/dev/shm`.
- [ ] **Upload the v2 adapters and v2 data to Hugging Face**, so the README's "reproducible from Hugging Face" claim holds
  again:
  - adapters (in `~/legal_lora_out/<run>/final_adapter` on the HPC) go to `ishan-jawale/indian-legal-lora-adapters`;
  - `to_finetune/data/v2/` goes to the dataset repo.

  First set `base_model:` in each adapter's `README.md` to the Hub id (for example `Qwen/Qwen3-VL-4B-Instruct`). The
  Hub rejects `/scratch/...` paths.

## Evaluation

- [ ] **Re-run Gemini on the v2 test set.** The "beats Gemini 3.7 Flash" result is from the old 100-question benchmark,
  which shared 13 questions with the training data. Use `evaluate_cluster.py --models gemini` with a key in `.env`.
- [ ] **Re-run the end-to-end RAG evaluation** (`notebooks/evaluation.ipynb`) with the new 4B model. The numbers in
  `notebooks/results/` were measured with the old model and before query rewriting.
- [ ] **Update the presentation material**: the files in `Confai/` (not in git: slides, poster, spec, PDF) and the text
  in `make_ppt.py` still quote the old numbers (for example ROUGE-2 14.85% and the 47.5k pairs).

## Model quality

- [ ] **Open-ended (`v3`) questions did not improve.** v2 scores about ROUGE-L 31, level with the old adapters (28–31).
  Better closed-book data is the likely fix: cleaner long-form answers, and fewer near-duplicate templated answers.
- [ ] **Repetition loops.** About 0.5% of answers (3 of 603, all vague `v3` questions) repeat a heading until the token
  limit. Consider a slightly higher `repeat_penalty`, or stopping on repeated lines in `src/llm.py`.
- [ ] **The `grounded` score (about 95 ROUGE-L) mostly measures answer format.** Add a faithfulness check, for example
  whether every cited section appears in the supplied evidence, to measure grounding itself.

## Web UI (`app/server.py`, `app/web/`)

- [ ] **Redesign: see [UI_UPGRADE.md](UI_UPGRADE.md).** Rebuild the front end in TypeScript (React + Vite), bring back
  the landing page and give the app a real visual
  identity (logo, palette, sans-serif for interface text), then the chat, sidebar and polish items listed there.

- [ ] **Test drafting end to end with a real model.** Ask for a document through the real pipeline (`agent_answer`),
  then check the document's preview, its fill-in form and the download. So far this path has only been exercised with
  the fake backend (`SEVA_FAKE_BACKEND=1`), which calls the same `generate_legal_document`.
- [ ] Try the **HPC model** and the **Cloudflare/ngrok tunnels** from the new UI. Only plain local answers and the LAN
  link have been tested.
- [ ] **Switching chats while an answer streams:** the answer finishes in the background, but reopening that chat
  before it finishes shows only the question.
- [ ] A few pipeline strings in `src/pipeline.py` still say "in the sidebar". Settings is now a drawer.
- [ ] Failed-login throttling is global (10 per minute, for all visitors), so a stranger guessing the password can
  lock out everyone else for a minute.

## Retrieval (from the README's known limitations)

- [ ] Index the **CPC First Schedule** (Orders and Rules, for example Order VII Rule 11).
- [ ] Add **keyword (BM25) retrieval** next to the dense search, for exact citations.

## Decisions for the owner

- [ ] **GovIntel data** (`to_finetune/data/v2/optional_govintel_nc.jsonl`, CC BY-NC): merge it with
  `build_dataset_v2.py --include-govintel` only if non-commercial use is acceptable.
- [ ] **Public repos:** before making any Hugging Face repo public, confirm the licence of the scraped Acts and
  judgments.

## Housekeeping

- The `msai-ai-dl` HPC account's 30 h monthly allowance is used up until it resets (about 1 January). Submit with
  `--account=general` until then.
- The HPC scratch holds about 36 GB of checkpoints in `/scratch/$USER/legal_lora/`. The `final_adapter` copies in
  `~/legal_lora_out/` are what matter; old checkpoints can be deleted.
