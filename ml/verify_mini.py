"""Grade generated Mini replies on exact conversions, formatting, and clarification."""
import argparse
import json
from pathlib import Path
import re

import torch
from peft import PeftModel

from mini_convert_prompt import answer_conversion
from model import BASE_MODEL, MINI_PROMPT_SYSTEM, load, prompt_tokens


def passes(reply, pattern):
    normalized = " ".join(reply.strip().removeprefix("**").removesuffix("**").split())
    return re.fullmatch(pattern, normalized, re.IGNORECASE) is not None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("adapter", nargs="+", help="Paths of adapters to score on the same prompts")
    parser.add_argument("--base", default=BASE_MODEL)
    parser.add_argument("--checks", type=Path, default=Path(__file__).with_name("mini-prompt-batch-02-checks.json"))
    parser.add_argument("--bf16", action="store_true")
    parser.add_argument("--calculator", action="store_true", help="Use the local calculator for recognized conversions")
    args = parser.parse_args()

    torch.set_num_threads(min(2, torch.get_num_threads()))
    tokenizer, base = load(args.base, torch.bfloat16 if args.bf16 else torch.float32)
    tokenizer.padding_side = "left"
    groups = json.loads(args.checks.read_text(encoding="utf-8"))
    rows = [(group, example) for group, examples in groups.items() for example in examples]
    model = PeftModel.from_pretrained(base, args.adapter[0]).eval()
    for index, path in enumerate(args.adapter):
        name = "default" if index == 0 else f"adapter_{index}"
        if index:
            model.load_adapter(path, adapter_name=name)
        model.set_adapter(name)
        counts = dict.fromkeys(groups, 0)
        assisted = 0
        print(path, flush=True)
        for start in range(0, len(rows), 4):
            chunk = rows[start:start + 4]
            checked = [answer_conversion(row["prompt"]) if args.calculator else None for _, row in chunk]
            unresolved = [row for (_, row), reply in zip(chunk, checked, strict=True) if reply is None]
            generated = []
            if unresolved:
                inputs = tokenizer.pad(
                    [{"input_ids": prompt_tokens(tokenizer, row["prompt"], MINI_PROMPT_SYSTEM)} for row in unresolved],
                    padding=True, return_tensors="pt",
                )
                with torch.inference_mode():
                    output = model.generate(
                        **inputs, max_new_tokens=40, do_sample=False, pad_token_id=tokenizer.pad_token_id,
                    )
                generated = tokenizer.batch_decode(output[:, inputs["input_ids"].shape[1]:], skip_special_tokens=True)
            replies = iter(generated)
            for (group, row), checked_reply in zip(chunk, checked, strict=True):
                reply = next(replies) if checked_reply is None else checked_reply
                assisted += checked_reply is not None
                correct = passes(reply, row["pattern"])
                counts[group] += correct
                result = {"prompt": row["prompt"], "expected": row["expected"], "reply": reply.strip(), "passed": correct}
                if args.calculator:
                    result["source"] = "model" if checked_reply is None else "calculator"
                print(json.dumps(result, ensure_ascii=False), flush=True)
        for group, score in counts.items():
            print(f"{group}: {score}/{len(groups[group])}", flush=True)
        if args.calculator:
            print(f"Calculator handled: {assisted}/{len(rows)}", flush=True)


if __name__ == "__main__":
    main()
