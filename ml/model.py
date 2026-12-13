"""Shared setup for the Mini 0.5 Beta adapter."""
from pathlib import Path
import json

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

from mini_identity import MINI_NAME

BASE_MODEL = "Qwen/Qwen2.5-0.5B-Instruct"
BASE_REVISION = "7ae557604adf67be50417f59c2c2f167def9a775"
SYSTEM = (
    "You are Mini 0.5 Beta by Zenith AI. Be friendly, accurate, and concise. "
    "Use clean language. Give practical examples and acknowledge uncertainty."
)
MINI_PROMPT_SYSTEM = (
    f"You are {MINI_NAME} by Zenith AI. Lead with a brief, accurate answer. "
    "Use clean language. Ask one short question when an essential detail is missing. "
    "Say when you cannot verify a fact."
)


def load(source: str, dtype: torch.dtype = torch.float32):
    revision = BASE_REVISION if source == BASE_MODEL else None
    tokenizer = AutoTokenizer.from_pretrained(source, revision=revision)
    model = AutoModelForCausalLM.from_pretrained(source, revision=revision, dtype=dtype)
    return tokenizer, model.to("cpu")


def read_examples(split: str):
    path = Path(__file__).with_name("examples.json")
    return json.loads(path.read_text(encoding="utf-8"))[split]


def read_curriculum(path: Path, split: str):
    if path.suffix == ".jsonl":
        # JSONL batches contain training examples only.
        if split != "train":
            return {}
        records = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
        return {path.stem: [(record["prompt"], record["response"]) for record in records]}
    sections = json.loads(path.read_text(encoding="utf-8"))
    return {topic: examples[split] for topic, examples in sections.items()}


def prompt_tokens(tokenizer, question: str, system: str = SYSTEM) -> list[int]:
    return tokenizer.apply_chat_template(
        [{"role": "system", "content": system}, {"role": "user", "content": question}],
        tokenize=True, add_generation_prompt=True, return_dict=False,
    )


def batch(tokenizer, question: str, answer: str, system: str = SYSTEM):
    prefix = prompt_tokens(tokenizer, question, system)
    tokens = tokenizer.apply_chat_template(
        [{"role": "system", "content": system}, {"role": "user", "content": question},
         {"role": "assistant", "content": answer}],
        tokenize=True, return_dict=False,
    )
    if tokens[:len(prefix)] != prefix or len(tokens) <= len(prefix):
        raise ValueError("The chat template did not produce a matching assistant prefix.")
    return {
        "input_ids": torch.tensor([tokens]),
        "labels": torch.tensor([[-100] * len(prefix) + tokens[len(prefix):]]),
    }
