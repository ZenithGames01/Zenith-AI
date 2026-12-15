"""Grade generated Mini replies on exact conversions, formatting, and clarification."""
import argparse
import json
from pathlib import Path
import re

import torch
from peft import PeftModel

from mini_calculator import answer_calculation
from mini_identity import answer_identity
from model import BASE_MODEL, MINI_PROMPT_SYSTEM, load, prompt_tokens


def passes(reply, pattern):
    normalized = " ".join(reply.strip().removeprefix("**").removesuffix("**").split())
    return re.fullmatch(pattern, normalized, re.IGNORECASE) is not None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("adapter", nargs="+", help="Paths of adapters to score on the same prompts")
    parser.add_argument("--base", default=BASE_MODEL)
    parser.add_argument("--checks", type=Path, action="append", help="Check file (repeatable)")
    parser.add_argument("--bf16", action="store_true")
    parser.add_argument("--calculator", action="store_true", help="Use the built-in calculator for recognized math and conversions")
    parser.add_argument("--local-answers", action="store_true", help="Use the calculator and exact model-name replies")
    args = parser.parse_args()

    torch.set_num_threads(min(2, torch.get_num_threads()))
    tokenizer, base = load(args.base, torch.bfloat16 if args.bf16 else torch.float32)
    tokenizer.padding_side = "left"
    groups = {}
    for path in args.checks or [Path(__file__).with_name("mini-prompt-batch-02-checks.json")]:
        additions = json.loads(path.read_text(encoding="utf-8"))
        if groups.keys() & additions.keys():
            parser.error(f"Duplicate check group in {path}")
        groups.update(additions)
    rows = [(group, example) for group, examples in groups.items() for example in examples]
    model = PeftModel.from_pretrained(base, args.adapter[0]).eval()
    for index, path in enumerate(args.adapter):
        name = "default" if index == 0 else f"adapter_{index}"
        if index:
            model.load_adapter(path, adapter_name=name)
        model.set_adapter(name)
        counts = dict.fromkeys(groups, 0)
        assisted = dict.fromkeys(("calculator", "identity"), 0)
        print(path, flush=True)
        for start in range(0, len(rows), 4):
            chunk = rows[start:start + 4]
            checked = []
            for _, row in chunk:
                prompt = row["prompt"]
                identity = answer_identity(prompt) if args.local_answers else None
                if identity is not None:
                    checked.append(("identity", identity))
                    continue
                calculation = answer_calculation(prompt) if args.calculator or args.local_answers else None
                checked.append(("calculator", calculation) if calculation is not None else ("model", None))
            unresolved = [row for (_, row), (_, reply) in zip(chunk, checked, strict=True) if reply is None]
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
            for (group, row), (source, checked_reply) in zip(chunk, checked, strict=True):
                reply = next(replies) if checked_reply is None else checked_reply
                if source in assisted:
                    assisted[source] += 1
                correct = passes(reply, row["pattern"])
                counts[group] += correct
                result = {"prompt": row["prompt"], "expected": row["expected"], "reply": reply.strip(), "passed": correct}
                if args.calculator or args.local_answers:
                    result["source"] = source
                print(json.dumps(result, ensure_ascii=False), flush=True)
        for group, score in counts.items():
            print(f"{group}: {score}/{len(groups[group])}", flush=True)
        if args.calculator or args.local_answers:
            print(f"Calculator handled: {assisted['calculator']}/{len(rows)}", flush=True)
        if args.local_answers:
            print(f"Identity handled: {assisted['identity']}/{len(rows)}", flush=True)


if __name__ == "__main__":
    main()
