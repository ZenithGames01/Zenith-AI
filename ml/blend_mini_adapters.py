"""Interpolate adapters with matching LoRA parameters and the same starting weights."""
import argparse
import json
from pathlib import Path

import torch
from safetensors.torch import load_file, save_file


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous", type=Path)
    parser.add_argument("trained", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--fraction", required=True, type=float)
    args = parser.parse_args()
    if not 0 <= args.fraction <= 1:
        parser.error("fraction must be between 0 and 1")
    if args.output.exists() and (not args.output.is_dir() or any(args.output.iterdir())):
        parser.error("choose an empty output directory")

    previous_config = json.loads((args.previous / "adapter_config.json").read_text())
    trained_config = json.loads((args.trained / "adapter_config.json").read_text())
    for config in (previous_config, trained_config):
        modules = config.get("target_modules")
        if isinstance(modules, list):
            config["target_modules"] = sorted(modules)
    if previous_config != trained_config:
        parser.error("adapter configurations must match")

    previous = load_file(args.previous / "adapter_model.safetensors")
    trained = load_file(args.trained / "adapter_model.safetensors")
    if previous.keys() != trained.keys():
        parser.error("adapter tensor names must match")

    blended = {}
    for name, original in previous.items():
        updated = trained[name]
        if original.shape != updated.shape or original.dtype != updated.dtype or not original.is_floating_point():
            parser.error(f"incompatible tensor {name}")
        blended[name] = torch.lerp(original, updated, args.fraction)

    args.output.mkdir(parents=True, exist_ok=True)
    save_file(blended, args.output / "adapter_model.safetensors", metadata={"format": "pt"})
    (args.output / "adapter_config.json").write_text(json.dumps(trained_config, indent=2) + "\n")
    print(f"Saved {args.fraction:g} interpolation to {args.output}")


if __name__ == "__main__":
    main()
