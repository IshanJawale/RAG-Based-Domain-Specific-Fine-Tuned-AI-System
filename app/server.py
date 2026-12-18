"""
server.py - SEVA AI web app: a Starlette API plus the built front end in app/web/dist/ (source in app/frontend/).

Run from anywhere:
    python app/server.py [--port 8501] [--host 0.0.0.0] [--no-browser]

Environment (.env): APP_PASSWORD, APP_SECRET, TUNNEL, NGROK_AUTHTOKEN, MOBILE_ACCESS (see mobile_access.py).
SEVA_FAKE_BACKEND=1 serves canned answers without loading any model or index (for UI work and screenshots).
"""

import argparse
import asyncio
import hashlib
import functools
import hmac
import json
import os
import queue
import re
import secrets
import sys
import tempfile
import threading
import time
import webbrowser
from contextlib import asynccontextmanager
from ipaddress import ip_address
from pathlib import Path
from urllib.parse import quote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT / "app" / "web" / "dist"  # built by `npm --prefix app/frontend run build` (committed)
DOCS_ROOT = (ROOT / "generated_documents").resolve()
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "app"))
os.chdir(ROOT)  # src/ writes generated_documents/ relative to the working directory

from dotenv import load_dotenv  # noqa: E402

load_dotenv(ROOT / ".env")

import uvicorn  # noqa: E402
from itsdangerous import BadSignature, URLSafeTimedSerializer  # noqa: E402
from starlette.applications import Starlette  # noqa: E402
from starlette.concurrency import run_in_threadpool  # noqa: E402
from starlette.datastructures import MutableHeaders  # noqa: E402
from starlette.requests import Request  # noqa: E402
from starlette.responses import FileResponse, JSONResponse, Response, StreamingResponse  # noqa: E402
from starlette.routing import Mount, Route  # noqa: E402
from starlette.staticfiles import StaticFiles  # noqa: E402

import chat_store  # noqa: E402
import mobile_access  # noqa: E402
from src.document_generator import generate_legal_document  # noqa: E402
from src.generation import tidy_markdown  # noqa: E402
from src.legal_formats import BLANK, FORMATS, missing_fields, read_docx_preview  # noqa: E402

FAKE = os.getenv("SEVA_FAKE_BACKEND") == "1"
DOMAIN = "legal"
HISTORY_TURNS = 6  # earlier messages handed to the model for follow-up questions
MAX_QUESTION = 4000
DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
HPC_TUNNEL_COMMAND = "ssh -N -L 8000:cn02:8000 ishan.jawale.pg26@hpc.plaksha.edu.in"
KNOWLEDGE_BASE = {"total": 5676435, "high_court": 5002082, "supreme_court": 546547, "acts": 127806,
                  "engine": "LanceDB with BGE-small"}
MODE_LABELS = {"local": "Local corpus only", "hybrid": "Hybrid (local + web)", "web": "Web only", "none": "No evidence"}

# Loaded in the background by load_resources(); the real pipeline is imported there, so fake mode never pays for it
pipeline = None
llm = None
resources: dict = {"state": "loading", "error": None, "hybrid": None, "reranker": None, "web_search": None}
answer_lock = threading.Lock()  # one GPU: one answer at a time
store_lock = threading.RLock()  # chat file read-modify-write
_status_cache: dict = {"at": 0.0, "value": None}
_status_lock = threading.Lock()
PORT = 8501


# ----------------------------------------------------------------------
# Resources and backend status
# ----------------------------------------------------------------------
def load_resources() -> None:
    global pipeline, llm
    if FAKE:
        resources.update(state="ready")
        return
    try:
        from src import llm as llm_mod
        from src import pipeline as pipeline_mod
        from src.reranking import Reranker
        from src.retrieval import HybridRetriever
        from src.web_search import TavilySearcher

        llm, pipeline = llm_mod, pipeline_mod
        resources["hybrid"] = HybridRetriever()
        resources["reranker"] = Reranker()
        try:
            resources["web_search"] = TavilySearcher()
        except Exception:
            resources["web_search"] = None
        resources["state"] = "ready"
    except Exception as e:  # shown by the UI instead of hanging
        resources.update(state="error", error=f"{type(e).__name__}: {e}")
        print(f"[resources] failed to load: {e}", flush=True)


def backend_status() -> dict:
    """HPC status and model list, cached for 20 s (the HPC probe can take a moment)."""
    with _status_lock:
        if _status_cache["value"] and time.time() - _status_cache["at"] < 20:
            return _status_cache["value"]
        if FAKE:
            value = {"hpc": None, "hpc_model": "Qwen3-VL-Legal (HPC Cluster - RTX PRO 6000)",
                     "models": ["Qwen3-VL-4B-Legal (Fine-Tuned)", "Qwen3-VL-8B-Legal (Fine-Tuned)", "Qwen3-VL-4B-Instruct",
                                "Qwen3-VL-Legal (HPC Cluster - RTX PRO 6000)", "Gemini 3.7 Flash (Cloud API)"],
                     "default": "Qwen3-VL-4B-Legal (Fine-Tuned)"}
        else:
            from src import llm as llm_mod

            hpc = llm_mod.check_hpc_server()
            models = llm_mod.get_available_models() or [llm_mod.DEFAULT_MODEL]
            value = {"hpc": hpc, "hpc_model": llm_mod.HPC_MODEL_NAME, "models": models,
                     "default": llm_mod.DEFAULT_MODEL if llm_mod.DEFAULT_MODEL in models else models[0]}
        _status_cache.update(at=time.time(), value=value)
        return value


def mode_labels() -> dict:
    return pipeline.MODE_LABELS if pipeline else MODE_LABELS


# ----------------------------------------------------------------------
# Access control
# ----------------------------------------------------------------------
_serializer = URLSafeTimedSerializer(os.getenv("APP_SECRET") or secrets.token_hex(32), salt="seva-session")
_failures: list[float] = []
SESSION_COOKIE = "seva_session"
SESSION_DAYS = 30
FORWARD_HEADERS = ("cf-connecting-ip", "x-forwarded-for", "x-forwarded-host")


def _password() -> str:
    return os.getenv("APP_PASSWORD") or ""


def _password_tag() -> str:
    return hashlib.sha256(_password().encode()).hexdigest()[:16]  # changing the password signs everyone out


def is_local(request: Request) -> bool:
    """The laptop's own browser. Cloudflare tunnel traffic also arrives from 127.0.0.1, so a loopback address
    only counts when no proxy header is present; the Host header is never trusted."""
    host = request.client.host if request.client else ""
    try:
        ip = ip_address(host)
        ip = ip.ipv4_mapped or ip if ip.version == 6 else ip
        if not ip.is_loopback:
            return False
    except ValueError:
        return False
    return not any(h in request.headers for h in FORWARD_HEADERS)


def is_authed(request: Request) -> bool:
    if not _password() or is_local(request):
        return True
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        return False
    try:
        data = _serializer.loads(token, max_age=SESSION_DAYS * 86400)
    except BadSignature:
        return False
    return isinstance(data, dict) and hmac.compare_digest(str(data.get("p", "")), _password_tag())


def same_origin(request: Request) -> bool:
    """Blocks other websites from driving the app through the visitor's browser."""
    origin = request.headers.get("origin")
    if not origin:
        return True
    return urlsplit(origin).netloc.lower() == (request.headers.get("host") or "").lower()


SECURITY_HEADERS = {
    "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; "
                               "connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
}


class Guard:
    """Pure ASGI middleware: origin check, API authentication and security headers."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        request = Request(scope)
        path = scope["path"]

        async def reject(status, message):
            await JSONResponse({"error": message}, status_code=status)(scope, receive, send_with_headers)

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for k, v in SECURITY_HEADERS.items():
                    headers.setdefault(k, v)
            await send(message)

        if request.method in ("POST", "PUT", "PATCH", "DELETE") and not same_origin(request):
            return await reject(403, "Cross-site request blocked.")
        if path.startswith("/api/") and path != "/api/login" and not is_authed(request):
            return await reject(401, "Password required.")
        await self.app(scope, receive, send_with_headers)


async def api_login(request: Request):
    body = await read_json(request)
    now = time.time()
    _failures[:] = [t for t in _failures if now - t < 60]
    if len(_failures) >= 10:  # global, so spoofed proxy headers cannot dodge it
        return JSONResponse({"error": "Too many attempts. Wait a minute and try again."}, status_code=429)
    if not _password() or is_local(request):
        return {"ok": True}
    given = str(body.get("password", "")).encode()
    if not hmac.compare_digest(hashlib.sha256(given).digest(), hashlib.sha256(_password().encode()).digest()):
        _failures.append(now)
        await asyncio.sleep(1)
        return JSONResponse({"error": "Wrong password."}, status_code=401)
    resp = JSONResponse({"ok": True})
    secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    resp.set_cookie(SESSION_COOKIE, _serializer.dumps({"p": _password_tag()}), max_age=SESSION_DAYS * 86400,
                    httponly=True, samesite="lax", secure=secure, path="/")
    return resp


# ----------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------
class ApiError(Exception):
    def __init__(self, status: int, message: str):
        self.status, self.message = status, message


async def read_json(request: Request) -> dict:
    if not request.headers.get("content-type", "").lower().startswith("application/json"):
        raise ApiError(415, "Send JSON.")
    try:
        body = await request.json()
    except ValueError:
        raise ApiError(400, "Invalid JSON.")
    if not isinstance(body, dict):
        raise ApiError(400, "Expected a JSON object.")
    return body


def _json_default(o):
    try:
        return float(o)  # numpy scalars from the retriever
    except (TypeError, ValueError):
        return str(o)


def dumps(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, default=_json_default)


def api(fn):
    """Endpoint decorator: a returned dict becomes a JSON response (Starlette needs Response objects)."""
    def wrap(result):
        return JSONResponse(json.loads(dumps(result))) if isinstance(result, (dict, list)) else result

    if asyncio.iscoroutinefunction(fn):
        @functools.wraps(fn)
        async def wrapper(request):
            return wrap(await fn(request))
    else:
        @functools.wraps(fn)
        def wrapper(request):
            return wrap(fn(request))
    return wrapper


def safe_doc_path(value) -> Path | None:
    """A stored document path, only if it is an existing .docx inside generated_documents/."""
    if not value or not isinstance(value, str):
        return None
    try:
        full = (ROOT / value).resolve()
    except (OSError, ValueError):
        return None
    if not full.is_relative_to(DOCS_ROOT) or full.suffix.lower() != ".docx" or not full.is_file():
        return None
    return full


def document_info(msg: dict) -> dict | None:
    path = safe_doc_path(msg.get("document_path"))
    if not path:
        return None
    args = msg.get("document_args") or {}
    key = args.get("document_type")
    blanks = missing_fields(key, args) if key in FORMATS else []
    return {"type": msg.get("document_type") or "Document", "filename": path.name, "blanks": len(blanks),
            "known_format": key in FORMATS}


def public_message(msg: dict) -> dict:
    """A stored message as the browser sees it: no server paths, document summarised, markdown repaired."""
    out = {k: v for k, v in msg.items() if k not in ("document_path", "document_args")}
    if out.get("role") == "assistant" and out.get("content"):
        out["content"] = tidy_markdown(out["content"])  # also repairs answers saved before the fix
    info = document_info(msg) if msg.get("document_path") else None
    if info:
        out["document"] = info
    return out


def chat_summary(chat: dict) -> dict:
    return {"id": chat["id"], "title": chat["title"], "updated": chat["updated"],
            "label": chat_store.relative_label(chat["updated"]), "group": chat_store.group_label(chat["updated"])}


def get_chat(chats: list[dict], chat_id: str) -> dict:
    chat = next((c for c in chats if c["id"] == chat_id), None)
    if chat is None:
        raise ApiError(404, "Chat not found.")
    return chat


def get_message(chat: dict, idx: str) -> dict:
    if not idx.isdigit() or int(idx) >= len(chat["messages"]):
        raise ApiError(404, "Message not found.")
    return chat["messages"][int(idx)]


def clamp(value, low, high, default):
    try:
        return max(low, min(high, int(value)))
    except (TypeError, ValueError):
        return default


def friendly_error(e: Exception) -> str:
    text = str(e)
    low = text.lower()
    if "hpc" in low:
        return "The HPC model server is not reachable. Open the SSH tunnel shown in Settings, or pick another model."
    if "llama" in low or "did not respond" in low or "connection" in low or "timed out" in low:
        return ("The model server did not respond. Check that llama-server is installed (see README) "
                "or pick another model in Settings.")
    return f"Something went wrong while answering: {text}"


# ----------------------------------------------------------------------
# Status and chats
# ----------------------------------------------------------------------
async def api_status(request: Request):
    be = await run_in_threadpool(backend_status)
    return {
        "state": resources["state"], "error": resources["error"], "fake": FAKE,
        "models": be["models"], "default_model": be["default"], "hpc": be["hpc"], "hpc_model": be["hpc_model"],
        "hpc_tunnel_command": HPC_TUNNEL_COMMAND,
        "web_search_available": FAKE or resources["web_search"] is not None,
        "knowledge_base": KNOWLEDGE_BASE, "mode_labels": mode_labels(),
        "phone_enabled": mobile_access.enabled(), "password_protected": bool(_password()) and not is_local(request),
    }


def api_chats(request: Request):
    with store_lock:
        chats = sorted(chat_store.load_chats(DOMAIN), key=lambda c: c["updated"], reverse=True)
    return {"chats": [chat_summary(c) for c in chats]}


def api_chat_get(request: Request):
    with store_lock:
        chat = get_chat(chat_store.load_chats(DOMAIN), request.path_params["chat_id"])
    return {**chat_summary(chat), "messages": [public_message(m) for m in chat["messages"]]}


async def api_chat_rename(request: Request):
    body = await read_json(request)
    title = " ".join(str(body.get("title", "")).split())[:80]
    if not title:
        raise ApiError(400, "Give the chat a title.")

    def work():
        with store_lock:
            chats = chat_store.load_chats(DOMAIN)
            chat = get_chat(chats, request.path_params["chat_id"])
            chat["title"] = title
            chat_store.save_chats(DOMAIN, chats)
            return chat_summary(chat)

    return await run_in_threadpool(work)


def api_chat_delete(request: Request):
    with store_lock:
        chats = chat_store.load_chats(DOMAIN)
        get_chat(chats, request.path_params["chat_id"])
        chat_store.save_chats(DOMAIN, [c for c in chats if c["id"] != request.path_params["chat_id"]])
    return {"ok": True}


def api_chats_clear(request: Request):
    with store_lock:
        chat_store.save_chats(DOMAIN, [])
    return {"ok": True}


def api_chat_export(request: Request):
    with store_lock:
        chat = get_chat(chat_store.load_chats(DOMAIN), request.path_params["chat_id"])
    name = (re.sub(r'[\\/:*?"<>|\r\n]+', " ", chat["title"]).strip()[:40] or "chat") + ".md"
    disposition = f"attachment; filename=\"chat.md\"; filename*=UTF-8''{quote(name)}"
    return Response(chat_store.to_markdown(chat), media_type="text/markdown; charset=utf-8",
                    headers={"Content-Disposition": disposition})


# ----------------------------------------------------------------------
# Documents
# ----------------------------------------------------------------------
def _doc_message(request: Request) -> tuple[list[dict], dict, dict]:
    chats = chat_store.load_chats(DOMAIN)
    chat = get_chat(chats, request.path_params["chat_id"])
    return chats, chat, get_message(chat, request.path_params["idx"])


def api_document_download(request: Request):
    with store_lock:
        _, _, msg = _doc_message(request)
    path = safe_doc_path(msg.get("document_path"))
    if not path:
        raise ApiError(404, "Document not found.")
    return FileResponse(path, media_type=DOCX_MIME, filename=path.name)


def api_document_preview(request: Request):
    with store_lock:
        _, _, msg = _doc_message(request)
    path = safe_doc_path(msg.get("document_path"))
    if not path:
        raise ApiError(404, "Document not found.")
    args = msg.get("document_args") or {}
    key = args.get("document_type")
    try:
        body, checklist = read_docx_preview(str(path))
    except Exception as e:
        raise ApiError(500, f"Preview unavailable: {e}")
    blanks = missing_fields(key, args) if key in FORMATS else []
    return {
        "type": msg.get("document_type") or "Document", "filename": path.name, "blank_marker": BLANK,
        "body": [{"text": t, "bold": b} for t, b in body[:150]], "truncated": len(body) > 150, "checklist": checklist,
        "blanks": [{**b, "label": b["name"].replace("_", " ").capitalize()} for b in blanks],
        "known_format": key in FORMATS,
    }


async def api_document_fill(request: Request):
    body = await read_json(request)
    values = body.get("values")
    if not isinstance(values, dict):
        raise ApiError(400, "Send the details to fill in.")

    def work():
        with store_lock:
            chats, chat, msg = _doc_message(request)
            args = msg.get("document_args") or {}
            key = args.get("document_type")
            if key not in FORMATS or not safe_doc_path(msg.get("document_path")):
                raise ApiError(404, "This document cannot be edited.")
            filled = {}
            for fld in missing_fields(key, args):
                raw = values.get(fld["name"])
                if isinstance(raw, list):
                    raw = "\n".join(str(x) for x in raw)
                text = str(raw or "").strip()
                if text:
                    filled[fld["name"]] = [x.strip() for x in text.splitlines() if x.strip()] if fld["is_list"] else " ".join(text.split())
            if not filled:
                raise ApiError(400, "Fill in at least one detail.")
            new_args = {**args, **filled}
            res = generate_legal_document(key, **{k: v for k, v in new_args.items() if k != "document_type"})
            if res.get("status") != "success":
                raise ApiError(500, res.get("message", "Could not regenerate the document."))
            msg.update(document_path=res["file_path"], document_args=new_args)
            chat["updated"] = time.time()
            chat_store.save_chats(DOMAIN, chats)
            return {"updated": len(filled), "message": public_message(msg)}

    return await run_in_threadpool(work)


# ----------------------------------------------------------------------
# Phone access
# ----------------------------------------------------------------------
async def api_phone(request: Request):
    links = await run_in_threadpool(mobile_access.phone_links, PORT)
    return {"enabled": mobile_access.enabled(), "tunnel_pending": mobile_access.tunnel_pending(), "links": links}


# ----------------------------------------------------------------------
# Asking
# ----------------------------------------------------------------------
def parse_settings(raw: dict) -> dict:
    be = backend_status()
    model = raw.get("model")
    return {
        "model": model if model in be["models"] else be["default"],
        "use_web": bool(raw.get("use_web", True)) and (FAKE or resources["web_search"] is not None),
        "enable_agent": bool(raw.get("enable_agent", True)),
        "use_context": bool(raw.get("use_context", True)),
        "top_k_retrieval": clamp(raw.get("top_k_retrieval"), 10, 50, 20),
        "top_k_rerank": clamp(raw.get("top_k_rerank"), 3, 10, 5),
    }


def run_real(question: str, history: list[dict], s: dict, emit, cancelled) -> dict:
    prep = pipeline.prepare_query(
        question, hybrid=resources["hybrid"], reranker=resources["reranker"],
        web_search=resources["web_search"] if s["use_web"] else None,
        top_k_retrieval=s["top_k_retrieval"], top_k_rerank=s["top_k_rerank"], history=history,
        step=lambda label: emit({"type": "step", "label": label}),
    )
    if pipeline.needs_agent(prep, s["enable_agent"]):
        emit({"type": "phase", "label": "Drafting the document with the legal agent" if prep["drafting"] else "Running the agent's tools"})
        agent_res = pipeline.agent_answer(prep, s["model"])
        emit({"type": "replace", "text": agent_res["response"]})
        return pipeline.finalize(prep, agent_res["response"], s["model"], agent_res)
    parts: list[str] = []
    gen = pipeline.stream_answer(prep, s["model"])
    try:
        for piece in gen:
            piece = str(piece)
            parts.append(piece)
            emit({"type": "token", "text": piece})
            if cancelled():
                break
    finally:
        gen.close()
    return pipeline.finalize(prep, "".join(parts), s["model"])


def answer_worker(chat_id: str, question: str, history: list[dict], s: dict, q: "queue.Queue", cancel: threading.Event) -> None:
    """Runs one answer on a worker thread, pushing events to `q`; ends with None."""
    emit = q.put
    try:
        if not answer_lock.acquire(blocking=False):
            emit({"type": "step", "label": "Waiting for the previous answer to finish"})
            answer_lock.acquire()
        try:
            error = None
            try:
                result = (fake_answer if FAKE else run_real)(question, history, s, emit, cancel.is_set)
            except Exception as e:
                error = friendly_error(e)
                print(f"[ask] failed: {type(e).__name__}: {e}", flush=True)
                result = {"content": f"Sorry, something went wrong while answering:\n\n`{e}`", "error": error}
            if cancel.is_set() and not result.get("error"):
                result["content"] = (result.get("content") or "").rstrip() + "\n\n*The connection closed before the answer finished.*"
            result.update(role="assistant", ts=time.time())
            with store_lock:
                chats = chat_store.load_chats(DOMAIN)
                chat = get_chat(chats, chat_id)
                chat["messages"].append(result)
                chat["updated"] = time.time()
                chat_store.save_chats(DOMAIN, chats)
            if error:
                emit({"type": "error", "message": error})
            emit({"type": "done", "message": public_message(result)})
        finally:
            answer_lock.release()
    except Exception as e:  # never leave the response hanging
        emit({"type": "error", "message": f"Something went wrong: {e}"})
    finally:
        q.put(None)


async def api_ask(request: Request):
    body = await read_json(request)
    question = str(body.get("question", "")).strip()
    if not question:
        raise ApiError(400, "Type a question first.")
    if len(question) > MAX_QUESTION:
        raise ApiError(400, f"Questions can be up to {MAX_QUESTION} characters.")
    if resources["state"] == "error":
        raise ApiError(503, f"The search index failed to load: {resources['error']}")
    if resources["state"] != "ready":
        raise ApiError(503, "The search index is still loading. Try again in a moment.")
    settings = await run_in_threadpool(parse_settings, body.get("settings") if isinstance(body.get("settings"), dict) else {})

    def start() -> tuple[dict, list[dict], bool]:
        with store_lock:
            chats = chat_store.load_chats(DOMAIN)
            chat_id = body.get("chat_id")
            created = not chat_id
            if created:
                chat = chat_store.new_chat()
                chat["title"] = chat_store.make_title(question)
                chats.append(chat)
            else:
                chat = get_chat(chats, str(chat_id))
            history = chat["messages"][-HISTORY_TURNS:] if settings["use_context"] else []
            chat["messages"].append({"role": "user", "content": question, "ts": time.time()})
            chat["updated"] = time.time()
            chat_store.save_chats(DOMAIN, chats)  # the question survives a page refresh mid-answer
            return chat, history, created

    chat, history, created = await run_in_threadpool(start)
    q: queue.Queue = queue.Queue()
    cancel = threading.Event()
    threading.Thread(target=answer_worker, args=(chat["id"], question, history, settings, q, cancel), daemon=True).start()

    async def stream():
        try:
            if created:
                yield dumps({"type": "chat", "chat": {"id": chat["id"], "title": chat["title"]}}) + "\n"
            finished = False
            while not finished:
                batch = []
                while True:
                    try:
                        item = q.get_nowait()
                    except queue.Empty:
                        break
                    if item is None:
                        finished = True
                        break
                    if batch and item["type"] == "token" and batch[-1]["type"] == "token":
                        batch[-1] = {"type": "token", "text": batch[-1]["text"] + item["text"]}
                    else:
                        batch.append(item)
                for item in batch:
                    yield dumps(item) + "\n"
                if not finished and not batch:
                    await asyncio.sleep(0.015)
        finally:
            cancel.set()  # client went away (or we are done): stop generating

    return StreamingResponse(stream(), media_type="application/x-ndjson", headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


# ----------------------------------------------------------------------
# Fake backend (SEVA_FAKE_BACKEND=1)
# ----------------------------------------------------------------------
FAKE_ANSWER = """## Anticipatory bail in short

Anticipatory bail is a direction to release a person on bail **before arrest**, when they have reason to believe they may be arrested for a non-bailable offence. It was Section 438 of the Code of Criminal Procedure, 1973. Since 1 July 2024 the same power sits in **Section 482 of the Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS)**.

### Who can ask, and where

- The application goes to the **Court of Session or the High Court**.
- It must be made *before* arrest. After arrest, the remedy is regular bail.
- The court may attach conditions: cooperate with the investigation, stay in the jurisdiction, surrender the passport.

### What the courts look at

1. The nature and gravity of the accusation.
2. The applicant's antecedents, including earlier convictions.
3. Whether the applicant may flee, or tamper with witnesses.
4. Whether the accusation is meant to injure or humiliate the applicant.

> The Constitution Bench in *Sushila Aggarwal v. State (NCT of Delhi)* held that anticipatory bail need not be time-limited and can continue until the end of the trial, unless the court says otherwise.

| Provision | Old law | New law |
|---|---|---|
| Anticipatory bail | Section 438 CrPC | Section 482 BNSS |
| Regular bail, non-bailable offence | Section 437 CrPC | Section 480 BNSS |

If the police have already registered an FIR, attach a copy to the application and say plainly what you fear. Speak to an advocate before you file: the grounds you plead matter more than the form."""

FAKE_DRAFT_ANSWER = """I have drafted a **notice under Section 80 of the Code of Civil Procedure, 1908** for the claim you described.

A few details are still blank in the document: the advocate's name and chamber address, and the Government officer's address. They show as highlighted `[●]` markers. Use *Fill in details* below to complete them, and the document is regenerated.

Before you send it, check that the two-month period under Section 80(1) is counted from the day the notice is *delivered*, not the day it is posted."""


def fake_sources(draft: bool) -> list[dict]:
    web = {"kind": "web", "type": "WEB", "title": "Anticipatory bail under BNSS: what changed from Section 438", "section": "https://www.livelaw.in/columns/anticipatory-bail-bnss",
           "url": "https://www.livelaw.in/columns/anticipatory-bail-bnss", "score": -0.84, "scored_by": "rerank",
           "text": "Section 482 BNSS keeps the structure of Section 438 CrPC but adds a duty on the court to consider the applicant's antecedents. The text of the older conditions has been carried across almost word for word."}
    sources = [
        {"kind": "act", "type": "ACT", "title": "The Bharatiya Nagarik Suraksha Sanhita, 2023", "section": "482", "url": None, "score": 6.412, "scored_by": "rerank",
         "text": "[The Bharatiya Nagarik Suraksha Sanhita, 2023] Section 482: Direction for grant of bail to person apprehending arrest. (1) When any person has reason to believe that he may be arrested on an accusation of having committed a non-bailable offence, he may apply to the High Court or the Court of Session for a direction under this section."},
        {"kind": "act", "type": "ACT", "title": "The Code of Criminal Procedure, 1973", "section": "438", "url": None, "score": 5.905, "scored_by": "rerank",
         "text": "[The Code of Criminal Procedure, 1973] Section 438: Direction for grant of bail to person apprehending arrest. (1) Where any person has reason to believe that he may be arrested on an accusation of having committed a non-bailable offence, he may apply to the High Court or the Court of Session for a direction that in the event of such arrest he shall be released on bail."},
        {"kind": "court", "type": "SUPREME_COURT", "title": "Sushila Aggarwal v. State (NCT of Delhi)", "section": "Supreme Court of India", "url": None, "score": 4.77, "scored_by": "rerank",
         "text": "[Supreme Court of India - 2020] Sushila Aggarwal v. State (NCT of Delhi). The protection granted under Section 438 does not have to be limited to a fixed period; it can enure until the end of the trial, though courts may limit it where the facts demand."},
        {"kind": "court", "type": "HIGH_COURT", "title": "Gurbaksh Singh Sibbia v. State of Punjab (as applied by the Bombay High Court)", "section": "High Court of India", "url": None, "score": 3.12, "scored_by": "rerank",
         "text": "[High Court of India - 2023] The High Court applied the Sibbia principles: no rigid formula, and no blanket denial where the apprehension of arrest is real and the applicant offers to cooperate."},
        web,
    ]
    if draft:
        sources = [
            {"kind": "act", "type": "ACT", "title": "The Code of Civil Procedure, 1908", "section": "80", "url": None, "score": 5.2, "scored_by": "rerank",
             "text": "[The Code of Civil Procedure, 1908] Section 80: Notice. No suit shall be instituted against the Government until the expiration of two months next after notice in writing has been delivered to the officer."},
            sources[2],
        ]
    return sources


def fake_answer(question: str, history, s: dict, emit, cancelled) -> dict:
    draft = "draft" in question.lower()
    if "simulate error" in question.lower():
        raise RuntimeError("llama-server did not respond")
    pause = (lambda _t: None) if s.get("instant") else time.sleep
    steps = ["Analysing query intent", "Searching Acts, Supreme Court and High Court corpora",
             f"Reranking {s['top_k_retrieval']} candidates"] + ([] if draft else ["Searching the web"])
    for label in steps:
        emit({"type": "step", "label": label})
        pause(0.6)
    routing = {
        "source": "LOCAL" if draft else "BOTH", "intent": "DRAFTING" if draft else "STATUTE",
        "reasoning": ("Drafting request: Notice to Government (Section 80 CPC). Clear statutory subject with a procedural flavour."
                      if draft else "Names a section and asks for a procedure: the router wants both the bare act and current commentary."),
        "mode": "local" if draft else "hybrid",
        "decision": ("Strong local match (top score 5.20): answered from the legal corpus." if draft
                     else "Router asked for both local jurisprudence and live web context."),
        "top_local_score": 5.2 if draft else 6.412, "search_query": None if draft else "anticipatory bail Section 438 CrPC Section 482 BNSS procedure",
        "document_format": ({"label": "Notice to Government (Section 80 CPC)", "basis": "Section 80, Code of Civil Procedure, 1908"} if draft else None),
        "follow_up": False,
    }
    base = {"routing": routing, "sources": fake_sources(draft), "used_web": not draft, "tool_used": None, "document_path": None,
            "document_type": None, "document_args": None, "model": s["model"]}
    if draft:
        emit({"type": "phase", "label": "Drafting the document with the legal agent"})
        pause(1.0)
        args = {"document_type": "section_80_cpc_notice", "sender_name": "Asha Verma", "sender_address": "14 Lake Road, Pune",
                "recipient_name": "The Collector, Pune", "subject": "Notice under Section 80 CPC for non-payment of land compensation",
                "facts": ["My client's land at Hadapsar was acquired in 2021.", "Compensation of Rs. 18,00,000 was awarded but has not been paid."],
                "cause_of_action": "The cause of action arose when the award was declared on 4 March 2022 and payment was not made within the statutory period.",
                "claims": ["Payment of the awarded compensation with interest.", "Costs of the notice."]}
        res = generate_legal_document(args["document_type"], **{k: v for k, v in args.items() if k != "document_type"})
        content = FAKE_DRAFT_ANSWER
        emit({"type": "replace", "text": content})
        return {**base, "content": tidy_markdown(content), "tool_used": "create_legal_document", "document_path": res["file_path"],
                "document_type": res["document_type"], "document_args": args}
    sent = []
    for piece in re.findall(r"\s*\S+", FAKE_ANSWER):
        emit({"type": "token", "text": piece})
        sent.append(piece)
        pause(0.02)
        if cancelled():
            break
    return {**base, "content": tidy_markdown("".join(sent))}


def seed_fake_history() -> None:
    """Fake mode keeps its chats in a temporary folder, with one finished demo chat to open at ?chat=demo."""
    chat_store.HISTORY_DIR = Path(tempfile.mkdtemp(prefix="seva_fake_chats_"))
    now = time.time()
    s = {"model": "Qwen3-VL-4B-Legal (Fine-Tuned)", "top_k_retrieval": 20, "instant": True}
    sink = lambda _e: None  # noqa: E731
    answer = fake_answer("What is anticipatory bail?", [], s, sink, lambda: False)
    answer.update(role="assistant", ts=now - 60)
    drafted = fake_answer("Draft a notice to the Collector", [], s, sink, lambda: False)
    drafted.update(role="assistant", ts=now - 7200)
    older = {"id": "old1", "title": "Section 138 limitation period", "created": now - 3 * 86400, "updated": now - 3 * 86400,
             "messages": [{"role": "user", "content": "Limitation period for a cheque bounce complaint?", "ts": now - 3 * 86400},
                          {"role": "assistant", "content": "A complaint must be filed within **one month** of the cause of action arising under Section 142(1)(b) of the NI Act.",
                           "ts": now - 3 * 86400, "routing": None, "sources": [], "model": s["model"]}]}
    demo = {"id": "demo", "title": "Anticipatory bail under Section 482 BNSS", "created": now - 120, "updated": now - 60,
            "messages": [{"role": "user", "content": "What is the procedure for anticipatory bail under Section 438 CrPC and its BNSS equivalent?", "ts": now - 120}, answer]}
    docs = {"id": "demodoc", "title": "Draft a notice to the Collector", "created": now - 7300, "updated": now - 7200,
            "messages": [{"role": "user", "content": "Draft a notice to the Collector about unpaid land compensation.", "ts": now - 7300}, drafted]}
    chat_store.save_chats(DOMAIN, [demo, docs, older])


# ----------------------------------------------------------------------
# App
# ----------------------------------------------------------------------
class WebFiles(StaticFiles):
    async def get_response(self, path, scope):
        resp = await super().get_response(path, scope)
        long_lived = path.startswith("assets/")  # Vite names these by content hash
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable" if long_lived else "no-cache"
        return resp


async def spa_index(request: Request):
    """The single-page app: /legal and /legal/<chat id> are routed in the browser, so refresh needs index.html."""
    index = WEB_DIR / "index.html"
    if not index.is_file():
        return JSONResponse({"error": "The web page is not built. Run: npm --prefix app/frontend ci && npm --prefix app/frontend run build"}, status_code=503)
    return FileResponse(index, media_type="text/html", headers={"Cache-Control": "no-cache"})


async def on_api_error(request: Request, exc: ApiError):
    return JSONResponse({"error": exc.message}, status_code=exc.status)


@asynccontextmanager
async def lifespan(app):
    threading.Thread(target=load_resources, daemon=True).start()
    if mobile_access.enabled():
        threading.Thread(target=mobile_access.open_tunnel, args=(PORT,), daemon=True).start()
    yield


routes = [
    Route("/api/login", api(api_login), methods=["POST"]),
    Route("/api/status", api(api_status)),
    Route("/api/phone", api(api_phone)),
    Route("/api/ask", api(api_ask), methods=["POST"]),
    Route("/api/chats", api(api_chats)),
    Route("/api/chats", api(api_chats_clear), methods=["DELETE"]),
    Route("/api/chats/{chat_id}", api(api_chat_get)),
    Route("/api/chats/{chat_id}", api(api_chat_rename), methods=["PATCH"]),
    Route("/api/chats/{chat_id}", api(api_chat_delete), methods=["DELETE"]),
    Route("/api/chats/{chat_id}/export", api(api_chat_export)),
    Route("/api/chats/{chat_id}/messages/{idx}/document", api(api_document_download)),
    Route("/api/chats/{chat_id}/messages/{idx}/document/preview", api(api_document_preview)),
    Route("/api/chats/{chat_id}/messages/{idx}/document/fill", api(api_document_fill), methods=["POST"]),
    Route("/legal", spa_index),
    Route("/legal/{rest:path}", spa_index),
    Mount("/", WebFiles(directory=WEB_DIR, html=True, check_dir=False), name="web"),
]
app = Starlette(routes=routes, exception_handlers={ApiError: on_api_error}, lifespan=lifespan)
app.add_middleware(Guard)


def main() -> None:
    global PORT
    ap = argparse.ArgumentParser(description="SEVA AI web app")
    ap.add_argument("--port", type=int, default=8501)
    ap.add_argument("--host", default="0.0.0.0", help="0.0.0.0 lets phones on the same Wi-Fi or hotspot connect")
    ap.add_argument("--no-browser", action="store_true", help="do not open the browser on this computer")
    args = ap.parse_args()
    PORT = args.port
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")  # the terminal QR code uses block characters
        except (AttributeError, ValueError):
            pass
    if FAKE:
        seed_fake_history()
        print("[fake backend] canned answers, no models loaded; chats are kept in a temporary folder", flush=True)
    url = f"http://localhost:{PORT}"
    print(f"\n  SEVA AI is starting at {url}\n", flush=True)
    if not args.no_browser:
        threading.Timer(1.5, webbrowser.open, args=(url,)).start()
    uvicorn.run(app, host=args.host, port=PORT, log_level="warning", proxy_headers=False)


if __name__ == "__main__":
    main()
