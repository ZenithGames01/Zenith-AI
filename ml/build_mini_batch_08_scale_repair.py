"""Generate paired drills for preserving source-scale clarification."""
import json
from pathlib import Path

from mini_conversions import convert


def examples():
    for index, value in enumerate(("-11.75", "-9.625", "-6.375", "-3.875", "-1.25", "1.125",
                                  "3.375", "6.625", "12.125", "21.375", "35.125", "41.625")):
        if index % 2:
            yield f"Convert {value} to Fahrenheit. Give only the number.", "What temperature scale are you converting from?"
            yield f"Convert {value}°C to Fahrenheit. Give only the number.", convert(value, "C", "F")
        else:
            yield f"Convert {value} to °F. Only give the number.", "What temperature scale are you converting from?"
            yield f"Convert {value}°C to °F. Only give the number.", convert(value, "C", "F")
    for value in ("1.925", "4.35", "9.875"):
        yield f"Convert {value} to centimeters. Give only the number.", "What unit are you converting from?"
        yield f"Convert {value} meters to centimeters. Give only the number.", convert(value, "m", "cm")
    for value in ("8.25", "19.75", "34.25"):
        yield f"Convert {value} to seconds. Give only the number.", "What unit are you converting from?"
        yield f"Convert {value} minutes to seconds. Give only the number.", convert(value, "min", "s")


if __name__ == "__main__":
    path = Path(__file__).with_name("mini-prompt-batch-08-scale-repair.jsonl")
    with path.open("w", encoding="utf-8") as stream:
        for prompt, response in examples():
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=stream)
