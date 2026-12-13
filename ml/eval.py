"""Compare Mini checkpoints on held-out examples."""
import argparse
from contextlib import nullcontext
from pathlib import Path

import torch
from peft import PeftModel

from model import BASE_MODEL, MINI_PROMPT_SYSTEM, SYSTEM, batch, load, prompt_tokens, read_curriculum, read_examples


def report(model, tokenizer, groups, label, system=SYSTEM):
    scores = {}
    for topic, examples in groups.items():
        losses = [
            model(**batch(tokenizer, question, answer, system), use_cache=False).loss.item()
            for question, answer in examples
        ]
        scores[topic] = losses
        print(f"{label} | {topic} ({len(losses)}) | loss {sum(losses) / len(losses):.3f}", flush=True)
    losses = [loss for topic_losses in scores.values() for loss in topic_losses]
    print(f"{label} | Overall ({len(losses)}) | loss {sum(losses) / len(losses):.3f}", flush=True)

def samples(model, tokenizer, groups, label, system=SYSTEM):
    questions = [examples[0][0] for examples in groups.values()]
    if len(questions) == 1:
        questions.append(next(iter(groups.values()))[1][0])
    for question in questions:
        ids = torch.tensor([prompt_tokens(tokenizer, question, system)])
        result = model.generate(
            input_ids=ids, attention_mask=torch.ones_like(ids), max_new_tokens=80,
            do_sample=False, pad_token_id=tokenizer.eos_token_id,
        )
        reply = tokenizer.decode(result[0, ids.shape[1]:], skip_special_tokens=True)
        print(f"{label} | {question}\n{reply.strip()}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("adapter")
    parser.add_argument("--base", default=BASE_MODEL)
    parser.add_argument("--curriculum", type=Path, action="append", help="Curriculum file (repeatable)")
    parser.add_argument("--reference-adapter", help="Compare against a previous adapter instead of base weights")
    parser.add_argument("--generate", action="store_true", help="Print paired sample replies")
    parser.add_argument("--bf16", action="store_true", help="Use bfloat16 weights on CPUs that support them")
    parser.add_argument("--mini-prompt", action="store_true", help="Use the Zenith Mini 0.5 training persona")
    args = parser.parse_args()

    torch.set_num_threads(min(2, torch.get_num_threads()))
    tokenizer, base = load(args.base, dtype=torch.bfloat16 if args.bf16 else torch.float32)
    model = PeftModel.from_pretrained(base, args.adapter).eval()
    groups = {"Foundations": read_examples("eval")}
    system = MINI_PROMPT_SYSTEM if args.mini_prompt else SYSTEM
    for curriculum in args.curriculum or []:
        groups.update(read_curriculum(curriculum, "eval"))

    with torch.inference_mode():
        model.eval()
        report(model, tokenizer, groups, "Mini adapter", system)
        if args.reference_adapter:
            model.load_adapter(args.reference_adapter, adapter_name="previous")
            model.set_adapter("previous")
            comparison = ("Previous Mini", nullcontext())
        else:
            comparison = ("Base", model.disable_adapter())
        label, context = comparison
        with context:
            report(model, tokenizer, groups, label, system)
            if args.generate:
                samples(model, tokenizer, groups, label, system)
        if args.generate:
            model.set_adapter("default")
            samples(model, tokenizer, groups, "Mini adapter", system)


if __name__ == "__main__":
    main()
