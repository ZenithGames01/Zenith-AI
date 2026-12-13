"""Generate contrastive examples with and without essential conversion details."""
import json
from pathlib import Path

from mini_conversions import convert


def examples():
    for amount in ("0.74", "1.63", "3.47", "14.2"):
        yield f"{amount} meters in centimeters? Digits only.", convert(amount, "m", "cm")
        yield f"{amount} in centimeters? Digits only.", "What is the starting unit?"
    for amount in ("7.25", "14.75", "22.5", "39.5"):
        yield f"How many seconds are in {amount} minutes? Give only digits.", convert(amount, "min", "s")
        yield f"How many seconds are in {amount}? Give only digits.", "What unit is the starting value in?"
    for amount in ("3.625", "4.875", "6.375", "12.375"):
        yield f"How many bytes is {amount} MiB? Reply with digits only.", convert(amount, "MiB", "byte")
        yield f"How many bytes is {amount}? Reply with digits only.", "What is the starting data unit?"
    for amount in ("-18.25", "-3.75", "9.25", "28.75"):
        yield f"Convert {amount}°C to Fahrenheit. Only give the number.", convert(amount, "C", "F")
        yield f"Convert {amount} to Fahrenheit. Only give the number.", "What temperature scale is the starting value in?"
    for amount in ("1.175", "2.625", "5.375", "7.125"):
        for system, label in (("US-gal", "U.S. liquid"), ("UK-gal", "UK imperial")):
            result = convert(amount, system, "L", 2)
            yield f"How many liters are in {amount} {label} gallons? Round to two decimals.", f"{result} L."
        yield f"How many liters are in {amount} gallons? Round to two decimals.", "Do you mean U.S. liquid gallons or UK imperial gallons?"
    for amount in ("1.875", "3.625", "5.875", "7.625"):
        yield (f"Pints in {amount} U.S. liquid gallons? Use U.S. liquid pints. Number only.",
               convert(amount, "US-gal", "US-pt"))
    for minutes, words in (("34", "thirty-four"), ("52", "fifty-two"), ("16.5", "sixteen and a half"), ("25.75", "twenty-five and three quarters")):
        yield f"How many seconds are in {words} minutes? Just the number.", convert(minutes, "min", "s")
    yield from [
        ("what is your model called? only name plz", "Zenith Mini 0.5"),
        ("who are you? give the model name only", "Zenith Mini 0.5"),
        ("tell me the model name, no greeting please", "Zenith Mini 0.5"),
        ("ur exact model pls no intro", "Zenith Mini 0.5"),
    ]


if __name__ == "__main__":
    path = Path(__file__).with_name("mini-prompt-batch-07-drills.jsonl")
    with path.open("w", encoding="utf-8") as stream:
        for prompt, response in examples():
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=stream)
