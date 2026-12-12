"""Train a small LoRA adapter for Mini 0.5 Beta on CPU."""
import argparse
import random
from pathlib import Path

import torch
from peft import LoraConfig, TaskType, get_peft_model

from model import BASE_MODEL, BASE_REVISION, batch, load, read_examples


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default=BASE_MODEL, help="Hub ID or local Qwen checkpoint")
    parser.add_argument("--output", type=Path, default=Path("data/mini-adapter"))
    parser.add_argument("--epochs", type=int, default=2)
    args = parser.parse_args()
    if args.epochs < 1:
        parser.error("--epochs must be positive")
    if args.output.exists() and any(args.output.iterdir()):
        parser.error("choose an empty output directory")

    torch.manual_seed(42)
    rng = random.Random(42)
    torch.set_num_threads(min(3, torch.get_num_threads()))
    tokenizer, base = load(args.base)
    model = get_peft_model(base, LoraConfig(
        task_type=TaskType.CAUSAL_LM, r=8, lora_alpha=16, lora_dropout=0.05,
        target_modules=["q_proj", "v_proj"],
    ))
    model.train()
    optimizer = torch.optim.AdamW(
        [param for param in model.parameters() if param.requires_grad], lr=3e-4,
    )
    examples = read_examples("train")
    for epoch in range(args.epochs):
        rng.shuffle(examples)
        losses = []
        for question, answer in examples:
            optimizer.zero_grad(set_to_none=True)
            loss = model(**batch(tokenizer, question, answer), use_cache=False).loss
            if not torch.isfinite(loss):
                raise RuntimeError("Training loss became non-finite.")
            loss.backward()
            optimizer.step()
            losses.append(loss.item())
        print(f"Epoch {epoch + 1}: mean training loss {sum(losses) / len(losses):.3f}", flush=True)

    if Path(args.base).is_dir():
        model.peft_config["default"].base_model_name_or_path = BASE_MODEL
    if model.peft_config["default"].base_model_name_or_path == BASE_MODEL:
        model.peft_config["default"].revision = BASE_REVISION
    model.save_pretrained(args.output)
    print(f"Saved adapter to {args.output}")


if __name__ == "__main__":
    main()
