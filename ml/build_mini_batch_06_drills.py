"""Generate practice for worded quantities, unit clarifications, and short replies."""
import json
from pathlib import Path

from mini_conversions import convert


def examples():
    for words, quantity in (
        ("nine", "9"), ("fourteen", "14"), ("nineteen", "19"), ("twenty-six", "26"),
        ("forty-two", "42"), ("three and a half", "3.5"), ("six and a quarter", "6.25"),
        ("thirteen and a half", "13.5"), ("twenty-eight and a half", "28.5"), ("forty and a quarter", "40.25"),
    ):
        yield f"How many seconds is {words} minutes? Give digits only.", convert(quantity, "min", "s")
    for quantity in ("0.625", "2.375", "5.875", "9.125"):
        yield f"Convert {quantity} UK imperial gallons to liters. Round to two places.", f"{convert(quantity, 'UK-gal', 'L', 2)} L."
        yield f"Convert {quantity} gallons to liters. The volume system is unspecified.", "Do you mean U.S. liquid gallons or UK imperial gallons?"
        yield (
            f"How many pints are in {quantity} gallons? I mean U.S. gallons and U.S. pints. Number only.",
            convert(quantity, "US-gal", "US-pt"),
        )
    yield from [
        ("just give your model name, no other text", "Zenith Mini 0.5"),
        ("what model r u? just the name pls", "Zenith Mini 0.5"),
        ("what's the exact label for your model? name only", "Zenith Mini 0.5"),
        ("Could I have your official model name only?", "Zenith Mini 0.5"),
        ("ur model name pls. no extra words", "Zenith Mini 0.5"),
        ("Who are you? Answer with just the model name.", "Zenith Mini 0.5"),
    ]


if __name__ == "__main__":
    path = Path(__file__).with_name("mini-prompt-batch-06-drills.jsonl")
    with path.open("w", encoding="utf-8") as stream:
        for prompt, response in examples():
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=stream)
