"""Build short clarification targets with fully specified conversion rehearsal."""
import json
from pathlib import Path

from mini_conversions import convert


def examples():
    for amount, target, target_unit, explicit_source, source_unit in (
        ("0.31", "centimeters", "cm", "meters", "m"),
        ("0.71", "centimeters", "cm", "meters", "m"),
        ("1.82", "centimeters", "cm", "meters", "m"),
        ("4.73", "millimeters", "mm", "meters", "m"),
        ("3.125", "bytes", "byte", "MiB", "MiB"),
        ("5.625", "bytes", "byte", "MiB", "MiB"),
        ("7.875", "bytes", "byte", "MiB", "MiB"),
        ("9.125", "bytes", "byte", "MiB", "MiB"),
        ("3.625", "seconds", "s", "minutes", "min"),
        ("9.625", "seconds", "s", "minutes", "min"),
        ("13.75", "seconds", "s", "minutes", "min"),
        ("16.625", "seconds", "s", "minutes", "min"),
        ("1.625", "liters", "L", "milliliters", "mL"),
        ("2.875", "liters", "L", "milliliters", "mL"),
        ("7.625", "milliliters", "mL", "liters", "L"),
        ("21.75", "milliliters", "mL", "liters", "L"),
    ):
        yield f"Convert {amount} to {target}. Only give the number.", "What unit are you converting from?"
        yield f"How many {target} is {amount}? Digits only.", "What unit are you converting from?"
        yield f"Convert {amount} {explicit_source} to {target}. Only give the number.", convert(amount, source_unit, target_unit)

    for amount in ("-7.75", "-12.25", "6.75", "28.25", "40.5", "78.5"):
        yield f"Convert {amount} to Fahrenheit. Only give the number.", "What temperature scale is the starting value in?"
        yield f"Convert {amount} degrees Celsius to Fahrenheit. Only give the number.", convert(amount, "C", "F")
    for amount in ("0.875", "2.625", "5.925", "8.125", "9.75", "12.5"):
        yield f"How many liters are in {amount} gallons? The system isn't specified.", (
            "Do you mean U.S. liquid gallons or UK imperial gallons?"
        )
        for system, label in (("US-gal", "U.S. liquid"), ("UK-gal", "UK imperial")):
            yield f"How many liters are in {amount} {label} gallons? Round to two decimals.", f"{convert(amount, system, 'L', 2)} L."

    yield from [
        ("What temp is 63 degrees in Celsius?", "What temperature scale is the starting value in?"),
        ("Convert 512 to bytes. I have no unit.", "What unit are you converting from?"),
        ("How many milliliters are in 5? I don't know the unit.", "What unit are you converting from?"),
        ("What is the volume of seven quarts in liters? I don't know the system.", "Do you mean U.S. liquid quarts or UK imperial quarts?"),
        ("who r you? just the model name and nothing else", "Zenith Mini 0.5"),
        ("please give only your model name, no other words", "Zenith Mini 0.5"),
        ("just type ur device model name pls", "Zenith Mini 0.5"),
        ("your model name only ty", "Zenith Mini 0.5"),
        ("what do i call u? name only", "Zenith Mini 0.5"),
        ("give the exact name of this model in plain text", "Zenith Mini 0.5"),
    ]


if __name__ == "__main__":
    path = Path(__file__).with_name("mini-prompt-batch-07-focused.jsonl")
    with path.open("w", encoding="utf-8") as stream:
        for prompt, response in examples():
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=stream)
