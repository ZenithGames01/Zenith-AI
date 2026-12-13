"""Generate practice using checked conversion factors and results."""
import json
from pathlib import Path

from mini_conversions import convert


def examples():
    for quantity in ("0.46", "1.57", "2.96", "5.16", "6.42"):
        answer = convert(quantity, "m", "cm")
        yield f"The calculator gives {quantity} m × 100 = {answer} cm. Give the result with its unit.", f"{answer} cm."
    for quantity in ("0.5", "1.75", "3.375", "5.25", "8.25"):
        answer = convert(quantity, "MiB", "byte")
        yield f"For {quantity} MiB, the calculator returned {answer} bytes. Output digits only.", answer
    for quantity in ("2.25", "4.5", "6.75", "9.5", "15.25"):
        answer = convert(quantity, "min", "s")
        yield f"The checked product {quantity} × 60 is {answer}. How many seconds is {quantity} minutes? Only the number.", answer
    for quantity in ("1.375", "2.875", "3.625", "5.125", "7.375"):
        answer = convert(quantity, "UK-gal", "L", 2)
        yield f"The calculator identifies UK imperial gallons and gives {answer} L for {quantity}. Give the result.", f"{answer} L."
    for quantity in ("-5.5", "3.75", "11.5", "17.5", "24.25"):
        answer = convert(quantity, "C", "F")
        yield f"The temperature calculator gives {answer}°F. The original measurement is {quantity}°C. Reply with only the Fahrenheit number.", answer
    yield from [
        ("The converter needs a starting unit. The question was 'Convert 36 to milliliters.' What should you ask?", "36 in what unit?"),
        ("My converter says it needs the volume system first. I entered 3.6 gallons.", "Do you mean U.S. liquid gallons or UK imperial gallons?"),
        ("I got a result of 770 seconds for 12 minutes. A checked calculation says 12 × 60 = 720. Give the correct result.", "720 seconds."),
        ("The answer is 18.18 liters and the user asked for units with the number. Output that answer.", "18.18 L"),
        ("A checked calculation returned 2457600 bytes. The user asked for digits only.", "2457600"),
    ]


if __name__ == "__main__":
    path = Path(__file__).with_name("mini-prompt-batch-05-drills.jsonl")
    with path.open("w", encoding="utf-8") as stream:
        for prompt, response in examples():
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=stream)
