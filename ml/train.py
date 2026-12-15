"""Train a small LoRA adapter for Mini 0.5 Beta on CPU."""
import argparse
from hashlib import sha256
from itertools import zip_longest
import json
from pathlib import Path
import random
from time import monotonic

import torch
from peft import LoraConfig, PeftModel, TaskType, get_peft_model

from model import BASE_MODEL, BASE_REVISION, MINI_PROMPT_SYSTEM, SYSTEM, batch, load, read_curriculum, read_examples


def training_plan(curricula: list[Path] | None, epochs: int):
    groups = {"foundations": read_examples("train")}
    for curriculum in curricula or []:
        groups.update(read_curriculum(curriculum, "train"))
    rng = random.Random(42)
    plan = []
    for _ in range(epochs):
        for group in groups.values():
            rng.shuffle(group)
        plan.extend(example for row in zip_longest(*groups.values()) for example in row if example is not None)
    return plan


def save_training_state(directory, run, step, optimizer):
    temporary = directory / "training_state.pt.tmp"
    torch.save({
        "run": run, "step": step, "optimizer": optimizer.state_dict(), "rng": torch.get_rng_state(),
    }, temporary)
    temporary.replace(directory / "training_state.pt")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default=BASE_MODEL, help="Hub ID or local Qwen checkpoint")
    parser.add_argument("--output", type=Path, default=Path("data/mini-adapter"))
    parser.add_argument("--epochs", type=int, default=2)
    parser.add_argument("--curriculum", type=Path, action="append", help="Curriculum file (repeatable)")
    start = parser.add_mutually_exclusive_group()
    start.add_argument("--start-from", type=Path, help="An existing adapter to keep training")
    start.add_argument("--resume", type=Path, help="A previous output directory with optimizer state")
    parser.add_argument("--minutes", type=float, help="Approximate wall-clock budget for this session")
    parser.add_argument("--snapshot-every", type=int, help="Save an evaluation adapter every N completed steps")
    parser.add_argument("--learning-rate", type=float, default=3e-4)
    parser.add_argument("--bf16", action="store_true", help="Use bfloat16 base weights on CPUs that support them")
    parser.add_argument("--mini-prompt", action="store_true", help="Use the Zenith Mini 0.5 training persona")
    args = parser.parse_args()
    if args.epochs < 1 or not 0 < args.learning_rate < 1:
        parser.error("--epochs and --learning-rate must be positive")
    if args.minutes is not None and not 0 < args.minutes < float("inf"):
        parser.error("--minutes must be a finite positive number")
    if args.snapshot_every is not None and args.snapshot_every < 1:
        parser.error("--snapshot-every must be positive")
    if args.output.exists() and (not args.output.is_dir() or any(args.output.iterdir())):
        parser.error("choose an empty output directory")

    started = monotonic()
    plan = training_plan(args.curriculum, args.epochs)
    dtype = torch.bfloat16 if args.bf16 else torch.float32
    system = MINI_PROMPT_SYSTEM if args.mini_prompt else SYSTEM
    settings = [plan, args.base, args.learning_rate, str(dtype)]
    if args.mini_prompt:
        settings.append(system)
    run = sha256(json.dumps(settings).encode()).hexdigest()
    state = None
    if args.resume:
        state = torch.load(args.resume / "training_state.pt", map_location="cpu", weights_only=True)
        if state["run"] != run or not 0 <= state["step"] < len(plan):
            parser.error("resume requires the same incomplete training plan and settings")

    torch.manual_seed(42)
    torch.set_num_threads(min(2, torch.get_num_threads()))
    tokenizer, base = load(args.base, dtype=dtype)
    adapter = args.resume or args.start_from
    if adapter:
        model = PeftModel.from_pretrained(base, adapter, is_trainable=True)
    else:
        model = get_peft_model(base, LoraConfig(
            task_type=TaskType.CAUSAL_LM, r=8, lora_alpha=16, lora_dropout=0.05,
            target_modules=["q_proj", "v_proj"],
        ))
    if Path(args.base).is_dir():
        model.peft_config["default"].base_model_name_or_path = BASE_MODEL
    if model.peft_config["default"].base_model_name_or_path == BASE_MODEL:
        model.peft_config["default"].revision = BASE_REVISION
    model.train()
    optimizer = torch.optim.AdamW(
        [param for param in model.parameters() if param.requires_grad], lr=args.learning_rate,
    )
    step = 0
    if state is not None:
        optimizer.load_state_dict(state["optimizer"])
        torch.set_rng_state(state["rng"])
        step = state["step"]

    first_step = step
    resumable = args.minutes is not None or args.resume is not None
    longest_step = 0
    recent_losses = []
    print(f"Training from step {step} of {len(plan)} on CPU.", flush=True)
    for question, answer in plan[step:]:
        elapsed = monotonic() - started
        if args.minutes is not None and elapsed + longest_step + 15 >= args.minutes * 60:
            break
        step_started = monotonic()
        optimizer.zero_grad(set_to_none=True)
        loss = model(**batch(tokenizer, question, answer, system), use_cache=False).loss
        if not torch.isfinite(loss):
            raise RuntimeError("Training loss became non-finite.")
        loss.backward()
        optimizer.step()
        step += 1
        if args.snapshot_every and step % args.snapshot_every == 0 and step < len(plan):
            snapshot = args.output / f"step-{step}"
            model.save_pretrained(snapshot, save_embedding_layers=False)
            if resumable:
                save_training_state(snapshot, run, step, optimizer)
            print(f"Saved evaluation snapshot at step {step} to {snapshot}.", flush=True)
        recent_losses.append(loss.item())
        longest_step = max(longest_step, monotonic() - step_started)
        if step % 10 == 0 or step == len(plan):
            print(f"Step {step}/{len(plan)} | recent mean loss {sum(recent_losses) / len(recent_losses):.3f}", flush=True)
            recent_losses.clear()

    if step == first_step:
        raise RuntimeError("The session budget expired before a training step completed.")
    model.save_pretrained(args.output, save_embedding_layers=False)
    if resumable:
        save_training_state(args.output, run, step, optimizer)
    print(f"Saved {step}/{len(plan)} steps to {args.output} in {(monotonic() - started) / 60:.1f} min.", flush=True)


if __name__ == "__main__":
    main()
