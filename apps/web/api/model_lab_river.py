"""Model lab: LoRA fine-tuning and sampling on River (river.ai).

A Vercel Python function. River's training API is a Python client only
(`river-client`), so the Next.js routes under /api/model-lab call this
function server-to-server and keep everything else (auth, billing, caps,
storage) on the Node side.

Every request must carry `x-model-lab-secret` equal to CRON_SECRET. The
function stores nothing: it returns results and the Node side saves them.

Ops (POST JSON body, `op` field):
  capabilities  -> the base models this River key can use
  train         -> one short LoRA run on the given chat examples, saved for inference
  sample        -> one prompt answered by the base model and (optionally) a checkpoint
"""

from __future__ import annotations

import hmac
import json
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler

# The tokenizer download needs a writable cache; /tmp is the only one on Vercel.
os.environ.setdefault("HF_HOME", "/tmp/hf")
os.environ.setdefault("TRANSFORMERS_NO_ADVISORY_WARNINGS", "1")

MAX_BODY_BYTES = 2_000_000
THINK_BLOCK = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)


class LabError(Exception):
    def __init__(self, code: str, message: str, status: int = 502):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _client():
    api_key = (os.environ.get("RIVER_API_KEY") or "").strip()
    if not api_key:
        raise LabError("RIVER_NOT_CONFIGURED", "RIVER_API_KEY is not set.", 503)
    import river_client as river

    endpoint = (os.environ.get("RIVER_ENDPOINT") or "api.river.ai").strip()
    return river, river.Client(api_key=api_key, endpoint=endpoint)


def _map_river_error(error: Exception) -> LabError:
    name = type(error).__name__
    text = str(error)[:300]
    if name == "AuthenticationError":
        return LabError("RIVER_AUTH_FAILED", "River refused the API key.", 502)
    lowered = text.lower()
    if "insufficient_funds" in lowered or "billing" in lowered:
        return LabError("RIVER_BILLING", f"River refused the job for billing: {text}", 402)
    if name == "CapacityError" or "resource_exhausted" in lowered or "capacity" in lowered:
        return LabError("RIVER_NO_CAPACITY", "River has no free capacity right now.", 503)
    if name == "ModelNotFoundError":
        return LabError("RIVER_MODEL_NOT_FOUND", "River does not offer that base model to this key.", 400)
    if name in ("RiverTimeoutError", "TimeoutError"):
        return LabError("RIVER_TIMEOUT", "River did not answer in time.", 504)
    return LabError("RIVER_FAILED", f"{name}: {text}", 502)


def _clean_reply(text: str) -> str:
    text = THINK_BLOCK.sub("", text or "")
    # A reply cut off inside an unclosed think block has no answer in it.
    if "<think>" in text.lower():
        text = text[: text.lower().index("<think>")]
    return text.strip()


def _reply_text(result) -> str:
    if result.status_code >= 400:
        raise LabError("RIVER_CHAT_FAILED", f"River chat returned {result.status_code}: {result.response_json[:300]}")
    payload = json.loads(result.response_json)
    choices = payload.get("choices") or []
    if not choices:
        raise LabError("RIVER_CHAT_EMPTY", "River returned no answer.")
    message = choices[0].get("message") or {}
    content = message.get("content")
    if isinstance(content, list):
        content = "".join(part.get("text", "") for part in content if isinstance(part, dict))
    return _clean_reply(content or "")


def _chat(client, messages, *, base_model, checkpoint_path=None, max_tokens=600, timeout=200.0):
    kwargs = {
        "max_tokens": max_tokens,
        "temperature": 0.7,
        "chat_template_kwargs": {"enable_thinking": False},
    }

    def call(extra):
        if checkpoint_path:
            return client.chat_complete_from_checkpoint(
                messages, checkpoint_path=checkpoint_path, base_model=base_model, timeout=timeout, **extra
            )
        return client.chat_complete(messages, base_model=base_model, timeout=timeout, **extra)

    result = call(kwargs)
    if 400 <= result.status_code < 500:
        # Some servers reject the template switch: retry once without it.
        kwargs.pop("chat_template_kwargs", None)
        result = call(kwargs)
    return _reply_text(result)


def _messages(system: str, task: str, answer: str | None = None):
    messages = [{"role": "system", "content": system}, {"role": "user", "content": task}]
    if answer is not None:
        messages.append({"role": "assistant", "content": answer})
    return messages


def op_capabilities(_body):
    _, client = _client()
    try:
        models = list(client.get_capabilities())
    except LabError:
        raise
    except Exception as error:  # noqa: BLE001 - mapped below
        raise _map_river_error(error)
    return {"models": models}


def op_train(body):
    started = time.monotonic()
    base_model = str(body.get("base_model") or "").strip()
    system = str(body.get("system") or "").strip()
    pairs = body.get("pairs") or []
    run_id = re.sub(r"[^a-zA-Z0-9_-]", "", str(body.get("run_id") or "run"))[:40] or "run"
    rank = int(body.get("rank") or 16)
    learning_rate = float(body.get("learning_rate") or 2e-4)
    max_steps = max(1, min(int(body.get("max_steps") or 8), 20))
    max_train_tokens = max(1000, int(body.get("max_train_tokens") or 400_000))
    max_example_tokens = max(256, min(int(body.get("max_example_tokens") or 1536), 4096))
    deadline_s = max(60.0, min(float(body.get("deadline_seconds") or 230), 780.0))
    if not base_model or not system or not isinstance(pairs, list) or len(pairs) < 3:
        raise LabError("INVALID_TRAIN_BODY", "base_model, system and at least 3 pairs are required.", 400)

    river, client = _client()
    from river_client.renderers import get_renderer

    losses: list[float] = []
    tokens_trained = 0
    try:
        with client.session(timeout=min(90.0, deadline_s / 2), project="model-lab", run=run_id) as session:
            model = session.create_model(base_model=base_model, lora=river.LoraConfig(rank=rank))
            renderer = get_renderer(base_model, thinking=False, tokenizer=model.tokenizer)
            data = []
            batch_tokens = 0
            for pair in pairs:
                task = str(pair.get("task") or "").strip()
                text = str(pair.get("text") or "").strip()
                if not task or not text:
                    continue
                example = renderer.build_training_example(
                    _messages(system, task, text), max_length=max_example_tokens
                )
                if example.num_loss_tokens == 0:
                    continue
                data.append(example.to_dict())
                batch_tokens += len(example.input_ids)
            if len(data) < 3:
                raise LabError("TOO_FEW_EXAMPLES", "Fewer than 3 usable training examples.", 400)

            # Full-batch steps: every step sees every example once. The token cap
            # bounds cost; the deadline keeps the call inside the function limit.
            steps = max(1, min(max_steps, max_train_tokens // max(batch_tokens, 1)))
            save_reserve = 45.0
            for step in range(steps):
                if step > 0 and time.monotonic() - started > deadline_s - save_reserve:
                    break
                result = model.forward_backward(data, loss_fn="cross_entropy")
                model.optim_step(lr=learning_rate, grad_clip_norm=1.0)
                loss = result.metrics.get("loss")
                losses.append(round(float(loss), 4) if loss is not None else None)
                tokens_trained += batch_tokens
            checkpoint = model.save_weights(f"lab-{run_id}", mode="inference")
    except LabError:
        raise
    except Exception as error:  # noqa: BLE001 - mapped below
        raise _map_river_error(error)

    return {
        "checkpoint_path": checkpoint.path,
        "losses": losses,
        "steps": len(losses),
        "examples": len(data),
        "tokens_per_step": batch_tokens,
        "tokens_trained": tokens_trained,
        "seconds": round(time.monotonic() - started, 1),
    }


def op_sample(body):
    base_model = str(body.get("base_model") or "").strip()
    system = str(body.get("system") or "").strip()
    task = str(body.get("task") or "").strip()
    checkpoint_path = str(body.get("checkpoint_path") or "").strip() or None
    include_base = body.get("include_base", True) is not False
    max_tokens = max(64, min(int(body.get("max_tokens") or 600), 1500))
    timeout = max(30.0, min(float(body.get("timeout_seconds") or 200), 780.0))
    if not base_model or not system or not task:
        raise LabError("INVALID_SAMPLE_BODY", "base_model, system and task are required.", 400)
    if checkpoint_path and not checkpoint_path.startswith("river://"):
        raise LabError("INVALID_CHECKPOINT", "checkpoint_path must be a river:// path.", 400)

    _, client = _client()
    messages = _messages(system, task)
    jobs = {}
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            if include_base:
                jobs["base"] = pool.submit(
                    _chat, client, messages, base_model=base_model, max_tokens=max_tokens, timeout=timeout
                )
            if checkpoint_path:
                jobs["tuned"] = pool.submit(
                    _chat,
                    client,
                    messages,
                    base_model=base_model,
                    checkpoint_path=checkpoint_path,
                    max_tokens=max_tokens,
                    timeout=timeout,
                )
            outputs = {key: job.result() for key, job in jobs.items()}
    except LabError:
        raise
    except Exception as error:  # noqa: BLE001 - mapped below
        raise _map_river_error(error)
    return {"base": outputs.get("base"), "tuned": outputs.get("tuned")}


OPS = {"capabilities": op_capabilities, "train": op_train, "sample": op_sample}


class handler(BaseHTTPRequestHandler):
    def _send(self, status: int, payload: dict):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("cache-control", "no-store")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _fail(self, code: str, message: str, status: int):
        self._send(status, {"ok": False, "error": {"code": code, "message": message}})

    def do_GET(self):
        self._fail("METHOD_NOT_ALLOWED", "POST only.", 405)

    def do_POST(self):
        secret = (os.environ.get("CRON_SECRET") or "").strip()
        given = (self.headers.get("x-model-lab-secret") or "").strip()
        if not secret or not given or not hmac.compare_digest(secret.encode(), given.encode()):
            self._fail("UNAUTHORIZED", "Not allowed.", 401)
            return
        try:
            length = int(self.headers.get("content-length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY_BYTES:
            self._fail("INVALID_BODY", "Body missing or too large.", 400)
            return
        try:
            body = json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            self._fail("INVALID_BODY", "Body is not JSON.", 400)
            return
        op = OPS.get(str(body.get("op") or "")) if isinstance(body, dict) else None
        if op is None:
            self._fail("UNKNOWN_OP", "Unknown op.", 400)
            return
        try:
            self._send(200, {"ok": True, **op(body)})
        except LabError as error:
            self._fail(error.code, error.message, error.status)
        except Exception as error:  # noqa: BLE001 - last resort, never leak a traceback
            self._fail("MODEL_LAB_PYTHON_FAILED", f"{type(error).__name__}: {str(error)[:300]}", 500)
