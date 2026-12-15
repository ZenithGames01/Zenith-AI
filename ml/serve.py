"""Serve local Mini inference for Zenith Chat on the loopback interface."""
import argparse
import json
from http.server import BaseHTTPRequestHandler, HTTPServer
from queue import Empty
from threading import Event, Thread

import torch
from peft import PeftModel
from transformers import StoppingCriteria, StoppingCriteriaList, TextIteratorStreamer

from mini_calculator import answer_chat_calculation
from model import BASE_MODEL, load

MODEL_ID = "zenith-mini-0.5-beta"


class StopOnDisconnect(StoppingCriteria):
    def __init__(self, disconnected):
        self.disconnected = disconnected

    def __call__(self, input_ids, scores, **kwargs):
        return self.disconnected.is_set()


def handler_for(tokenizer, model):
    class Handler(BaseHTTPRequestHandler):
        def send_json(self, status, payload):
            body = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def start_stream(self):
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()

        def event(self, payload):
            self.wfile.write(f"data: {payload}\n\n".encode())
            self.wfile.flush()

        def send_calculation(self, answer, stream, verified_tokens=None):
            metadata = {} if verified_tokens is None else {"zenith_calculation": {"tokens": verified_tokens}}
            if stream:
                try:
                    self.start_stream()
                    self.event(json.dumps({"choices": [{"delta": {"content": answer}}], **metadata}))
                    self.event("[DONE]")
                except (BrokenPipeError, ConnectionResetError):
                    pass
            else:
                self.send_json(200, {"choices": [{"message": {"content": answer}}], **metadata})

        def do_GET(self):
            if self.path == "/v1/models":
                self.send_json(200, {"data": [{"id": MODEL_ID}]})
            else:
                self.send_error(404)

        def do_POST(self):
            if self.path != "/v1/chat/completions":
                self.send_error(404)
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 262_144:
                    raise ValueError()
                body = json.loads(self.rfile.read(length))
                if body["model"] != MODEL_ID:
                    raise ValueError()
                messages = body["messages"]
                if not isinstance(messages, list) or not 0 < len(messages) <= 120:
                    raise ValueError()
                for message in messages:
                    if message["role"] not in {"system", "user", "assistant"} or not isinstance(message["content"], str):
                        raise ValueError()
                inputs = tokenizer.apply_chat_template(
                    messages, tokenize=True, add_generation_prompt=True,
                    return_dict=True, return_tensors="pt",
                )
                max_tokens = min(512, int(body.get("max_tokens", 128)))
                if max_tokens < 1 or inputs["input_ids"].shape[1] + max_tokens > 4096:
                    raise ValueError()
                temperature = float(body.get("temperature", 0.0))
                top_p = float(body.get("top_p", 0.95))
                if not (0 <= temperature <= 2 and 0 < top_p <= 1):
                    raise ValueError()
            except (ValueError, TypeError, KeyError):
                self.send_json(400, {"error": {"message": "Invalid or oversized chat request."}})
                return
            answer, verified = answer_chat_calculation(messages)
            if answer is not None:
                tokens = len(tokenizer.encode(answer, add_special_tokens=False))
                if tokens <= max_tokens:
                    self.send_calculation(answer, body.get("stream"), tokens if verified else None)
                    return
            options = dict(max_new_tokens=max_tokens, do_sample=temperature > 0,
                           pad_token_id=tokenizer.eos_token_id)
            if temperature > 0:
                options.update(temperature=temperature, top_p=top_p)
            if not body.get("stream"):
                with torch.inference_mode():
                    result = model.generate(**inputs, **options)
                text = tokenizer.decode(result[0, inputs["input_ids"].shape[1]:], skip_special_tokens=True)
                self.send_json(200, {"choices": [{"message": {"content": text}}]})
                return

            disconnected = Event()
            failed = Event()
            streamer = TextIteratorStreamer(tokenizer, skip_prompt=True, skip_special_tokens=True, timeout=30)

            def generate():
                try:
                    with torch.inference_mode():
                        model.generate(
                            **inputs, **options, streamer=streamer,
                            stopping_criteria=StoppingCriteriaList([StopOnDisconnect(disconnected)]),
                        )
                except Exception:
                    failed.set()
                    self.log_error("Local model generation failed.")
                    streamer.end()

            self.start_stream()
            worker = Thread(target=generate)
            worker.start()
            try:
                for text in streamer:
                    if text:
                        self.event(json.dumps({"choices": [{"delta": {"content": text}}]}))
                if failed.is_set():
                    self.event(json.dumps({"error": {"message": "Local model generation failed."}}))
                else:
                    self.event("[DONE]")
            except Empty:
                self.log_error("Local model generation timed out.")
            except (BrokenPipeError, ConnectionResetError):
                pass
            finally:
                disconnected.set()
                worker.join()

    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default=BASE_MODEL)
    parser.add_argument("--adapter", help="Directory containing the trained adapter")
    parser.add_argument("--port", type=int, default=8095)
    args = parser.parse_args()
    torch.set_num_threads(min(3, torch.get_num_threads()))
    tokenizer, model = load(args.base)
    if args.adapter:
        model = PeftModel.from_pretrained(model, args.adapter)
    with HTTPServer(("127.0.0.1", args.port), handler_for(tokenizer, model.eval())) as server:
        print(f"Mini inference listening on http://127.0.0.1:{args.port}/v1", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
