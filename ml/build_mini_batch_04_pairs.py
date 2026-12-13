"""Build matched pairs that differ in whether the source unit is specified."""
import json
from pathlib import Path

from mini_conversions import convert


def examples():
    for amount in ("0.27", "0.82", "1.64", "7.29"):
        yield f"Convert {amount} meters to centimeters, number only.", convert(amount, "m", "cm")
        yield f"Convert {amount} to centimeters, number only.", f"{amount} in what unit?"
    for amount in ("3.25", "6.5", "10.25", "16.5"):
        yield f"Convert {amount} minutes to seconds, digits only.", convert(amount, "min", "s")
        yield f"Convert {amount} to seconds, digits only.", f"{amount} in what unit?"
    for amount in ("1.5", "2.25", "6.5", "11"):
        yield f"Convert {amount} MiB to bytes, digits only.", convert(amount, "MiB", "byte")
        yield f"Convert {amount} to bytes, digits only.", f"{amount} in what unit?"
    for amount in ("1.25", "3.75", "5.25", "8.5"):
        yield f"{amount} UK imperial gallons in liters, rounded to two decimals?", f"{convert(amount, 'UK-gal', 'L', 2)} L."
        yield f"{amount} gallons in liters, rounded to two decimals?", "Do you mean U.S. liquid or UK imperial gallons?"
    for amount in ("-12", "7", "21", "34"):
        yield f"Convert {amount} degrees Celsius to Fahrenheit, number only.", convert(amount, "C", "F")
        yield f"Convert {amount} degrees to Fahrenheit, number only.", f"What temperature scale is {amount} in?"


if __name__ == "__main__":
    path = Path(__file__).with_name("mini-prompt-batch-04-pairs.jsonl")
    with path.open("w", encoding="utf-8") as stream:
        for prompt, response in examples():
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=stream)
