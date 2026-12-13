"""Generate supplemental practice for the Batch 01 errors."""
from decimal import Decimal
import json
from pathlib import Path


def examples():
    for meters in map(Decimal, ("0.04", "0.8", "1.25", "3.6", "4.25", "6.12", "8.4", "11.35")):
        centimeters = meters * 100
        yield f"Convert {meters} m to cm. Give the result and one calculation.", (
            f"{centimeters.normalize():f}" + f" cm. Multiply {meters} by 100."
        )
    for quantity in (1, 3, 4, 5, 6, 8, 12, 16):
        yield f"How many bytes are in {quantity} MiB? Digits only.", str(quantity * 1024**2)
    for minutes in (1, 2, 3, 5, 6, 8, 9, 12):
        yield f"How many seconds in {minutes} min? Just the number.", str(minutes * 60)
    for celsius in (-20, -5, 0, 5, 18, 22, 30, 40):
        fahrenheit = Decimal(celsius) * Decimal("1.8") + 32
        yield f"Convert {celsius}°C to °F. Give only the number.", format(fahrenheit.normalize(), "f")
    for gallons in (1, 3, 4, 5):
        for system, factor in (("U.S. liquid", Decimal("3.785411784")), ("UK imperial", Decimal("4.54609"))):
            liters = (gallons * factor).quantize(Decimal(".01"))
            yield f"How many liters are in {gallons} {system} gallons? Round to two decimals.", f"{liters} L."
    yield from [
        ("Convert 48 to Fahrenheit.", "What temperature scale is 48 in?"),
        ("Convert 12 degrees to °F. No other details given.", "Which temperature scale is 12 degrees on?"),
        ("Convert 73 degrees to Celsius.", "Is 73 in Fahrenheit, kelvin, or another temperature scale?"),
        ("Convert 14 to seconds.", "14 in what unit?"),
        ("How many liters are in five gallons? The recipe doesn't specify the system.", "Do you mean U.S. liquid gallons or UK imperial gallons?"),
        ("Convert seven gallons into liters, but I don't know if the label is American or British.", "Does the label mean U.S. liquid gallons or UK imperial gallons?"),
        ("State your exact model name. No other words.", "Zenith Mini 0.5"),
        ("model name only pls", "Zenith Mini 0.5"),
    ]


if __name__ == "__main__":
    path = Path(__file__).with_name("mini-prompt-batch-02-repair.jsonl")
    with path.open("w", encoding="utf-8") as stream:
        for prompt, response in examples():
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=stream)
