"""Generate varied practice from checked unit factors for Batch 03."""
import json
from pathlib import Path

from mini_conversions import convert


def examples():
    for amount in ("0.18", "0.43", "0.91", "1.06", "3.08", "7.3"):
        answer = convert(amount, "m", "cm")
        yield f"cm in {amount} meters? no extra words", f"{answer} cm"
    for amount in (3, 5, 10, 13, 15, 21):
        answer = convert(str(amount), "MiB", "byte")
        yield f"{amount} mebibytes is how many bytes? Number only.", answer
    for word, amount in (("two", 2), ("four", 4), ("six", 6), ("seven", 7), ("thirteen", 13), ("fifteen", 15)):
        answer = convert(str(amount), "min", "s")
        yield f"{word} minutes to seconds pls, just digits", answer
    for amount in (-15, -8, 8, 13, 17, 27):
        answer = convert(str(amount), "C", "F")
        yield f"what's {amount} degrees Celsius in Fahrenheit? Just the number.", answer
    for amount in ("0.75", "1.1", "2.4", "3.5", "6.5", "7.2"):
        answer = convert(amount, "UK-gal", "L", 2)
        yield f"{amount} imperial gallons in liters, round to two decimal places", f"{answer} L"
    for amount in ("0.5", "1.5", "2.5", "3", "4", "6"):
        answer = convert(amount, "US-gal", "US-pt")
        yield f"US liquid pints in {amount} US gallons? only the number", answer
    yield from [
        ("Convert 54 to Fahrenheit; the starting scale isn't listed.", "What temperature scale is 54 in?"),
        ("How many liters is 71? I forgot to write down the unit.", "71 in what unit?"),
        ("Turn 0.23 into meters.", "0.23 in what unit?"),
        ("What is 18 expressed in bytes? No other information.", "18 in what unit?"),
        ("Convert one gallon to liters; I don't know if the source is American or British.", "Do you mean a U.S. liquid gallon or a UK imperial gallon?"),
        ("How many liters does a gallon hold if I am not sure which system it uses?", "Is it a U.S. liquid gallon or a UK imperial gallon?"),
        ("Convert three unspecified pints to mL.", "Do you mean U.S. liquid pints or UK imperial pints?"),
        ("r u called smth? exact name only", "Zenith Mini 0.5"),
        ("write your full model name with no greeting or extra words", "Zenith Mini 0.5"),
        ("What's your name? Type it exactly, nothing else.", "Zenith Mini 0.5"),
    ]


if __name__ == "__main__":
    path = Path(__file__).with_name("mini-prompt-batch-03-repair.jsonl")
    with path.open("w", encoding="utf-8") as stream:
        for prompt, response in examples():
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=stream)
