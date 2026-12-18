# Next steps

Where things stood when work paused on 2026-12-18. Longer-term items are in [TODO.md](TODO.md); the UI plan is in
[UI_UPGRADE.md](UI_UPGRADE.md) and the design spec in [UI_DESIGN.md](UI_DESIGN.md).

## 1. New UI: done, one thing left to try

Committed on `feat/web-ui`: a React + TypeScript front end in `app/frontend/`, built into `app/web/dist/` (committed,
so running the app needs no Node). The old JavaScript UI is removed. Verified on 2026-12-18:

- type check, lint and formatting (`npm --prefix app/frontend run check`): pass;
- 38 unit tests: pass;
- 14 end-to-end tests against the fake backend: pass;
- the security checks: cross-site writes 403, path tricks 404, CSP on every page, no CSP errors in the console;
- JavaScript on first load of `/legal`: about 245 KB gzipped.

Left to do:
- [ ] Try it with the real model: `TUNNEL=none .venv/Scripts/python.exe app/server.py`, then
  <http://localhost:8501>. Ask a question and request a draft. Only the fake backend has been tested with the new UI.
- [ ] After changing anything in `app/frontend/src`, rebuild with `npm --prefix app/frontend run build` and commit
  `app/web/dist/` too.

## 2. Upload the new 4B model to Hugging Face

Blocked on a login. Either run `.venv/Scripts/hf.exe auth login` or put `HF_TOKEN=<write token>` in `.env`, then:

```
hf upload ishan-jawale/indian-legal-qwen3-vl-gguf Models/gguf/legal-qwen3-vl-4b.Q4_K_M.gguf legal-qwen3-vl-4b.Q4_K_M.gguf
```

Try the upload from the HPC first, since it has faster internet. The file there is
`~/legal_gguf/legal-qwen3-vl-4b.Q4_K_M.gguf`, with the same sha256 `3933e997…d878d6eb`. If the login node's time
limits get in the way, upload from the PC.

## 3. Open pull requests

- Fine-tuning v2 PR: https://github.com/IshanJawale/RAG-Based-Domain-Specific-Fine-Tuned-AI-System/pull/1. Review and
  merge it.
- The UI PR is based on PR #1's branch, `fix/finetune-pipeline`, so it shows only the UI changes. Merge PR #1 first.

## 4. Finance corpus downloader (paused)

The user chose Finance (Indian tax and compliance) as the next domain. The downloader in `scripts/finance_download/` is
written but has never been run, and nothing has been downloaded yet. The full record and the steps ahead are in
[scripts/finance_download/HANDOFF.md](scripts/finance_download/HANDOFF.md):

- test each source on a sample;
- start the detached run, tracked in `data/finance_raw/PROGRESS.md`;
- fill the gaps from blocked sites: incometaxindia.gov.in and mca.gov.in return Akamai 403s, and GST Council
  publishes AAR summaries only;
- turn the downloads into a RAG index.

## 5. Later (details in TODO.md)

- Build the 8B v2 GGUF on the HPC with `to_finetune/build_gguf_hpc.sh` (`SIZE=8b`, about 96 GB of memory).
- Re-run the Gemini comparison and the RAG notebook with the new models; update the old numbers in Confai and
  `make_ppt.py`.
- The `msai-ai-dl` GPU allowance resets around 2027-01-01; until then use the `general` account (12 h limit,
  pre-emptible).
- Set `APP_PASSWORD` in `.env` before using the public phone tunnel.
