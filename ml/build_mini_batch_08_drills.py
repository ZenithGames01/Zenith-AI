"""Build checked conversion rehearsal with explicit and missing source units."""
import json
from pathlib import Path

from mini_conversions import convert


def examples():
    for quantity in ("0.23", "0.36", "0.72", "1.12", "1.84", "2.78", "3.62", "7.24"):
        yield f"How many centimeters are in {quantity} meters? Give the number and unit.", f"{convert(quantity, 'm', 'cm')} cm."
    for quantity in ("1.125", "2.5", "3.25", "5.125", "6.75", "7.25", "8.625", "10.125"):
        yield f"How many bytes are in {quantity} MiB? Use digits only.", convert(quantity, "MiB", "byte")
    for quantity in ("6.75", "11.75", "15.5", "16.75", "19.25", "23.25", "24.75", "38.5"):
        yield f"How many seconds are in {quantity} minutes? Digits only.", convert(quantity, "min", "s")
    for quantity in ("-12.75", "-8.25", "-3.25", "2.75", "9.75", "13.75", "21.75", "24.75"):
        yield f"Convert {quantity}°C to °F. Give just the number.", convert(quantity, "C", "F")
    for quantity in ("0.375", "2.875", "4.625", "7.875"):
        for code, label in (("US-gal", "U.S. liquid"), ("UK-gal", "UK imperial")):
            yield f"Convert {quantity} {label} gallons to liters, rounded to two decimals.", f"{convert(quantity, code, 'L', 2)} L."
    for quantity in ("0.375", "0.875", "1.125", "2.125", "3.125", "4.375", "5.125", "6.125"):
        yield f"How many U.S. liquid pints are in {quantity} U.S. liquid gallons? Digits only.", convert(quantity, "US-gal", "US-pt")
    yield from [
        ("Convert 0.64 to centimeters. Only give the number.", "What unit are you converting from?"),
        ("How many bytes is 5.55? Use digits only.", "What is the starting data unit?"),
        ("How many seconds is 8.45? Only give the number.", "What unit are you converting from?"),
        ("Convert 17.2 to Fahrenheit. Only give the number.", "What is the starting temperature scale?"),
        ("How many liters are in 1.875 gallons? The gallon system is missing.", "Do you mean U.S. liquid gallons or UK imperial gallons?"),
        ("How many milliliters is 1.45? I don't have a unit.", "What unit are you converting from?"),
        ("who r u? give the model name only pls", "Zenith Mini 0.5"),
        ("only print ur exact model name without a greeting", "Zenith Mini 0.5"),
    ]


if __name__ == "__main__":
    path = Path(__file__).with_name("mini-prompt-batch-08-drills.jsonl")
    with path.open("w", encoding="utf-8") as stream:
        for prompt, response in examples():
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=stream)
