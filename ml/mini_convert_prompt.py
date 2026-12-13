"""Answer narrowly supported conversion questions with exact local arithmetic."""
import argparse
from decimal import Decimal
import re

from mini_conversions import AMBIGUOUS, TEMPERATURES, UNIT_GROUPS, convert

SYMBOLS = {*TEMPERATURES, *AMBIGUOUS, *(unit for group in UNIT_GROUPS for unit in group)}
WORDS = {
    "meter": "m", "metre": "m", "centimeter": "cm", "centimetre": "cm",
    "millimeter": "mm", "millimetre": "mm", "kilometer": "km", "kilometre": "km",
    "inch": "in", "inches": "in", "foot": "ft", "feet": "ft", "mile": "mi",
    "second": "s", "minute": "min", "hour": "h", "day": "day", "week": "week",
    "byte": "byte", "bit": "bit", "kilobyte": "KB", "kibibyte": "KiB",
    "megabyte": "MB", "mebibyte": "MiB", "gigabyte": "GB", "gibibyte": "GiB",
    "terabyte": "TB", "tebibyte": "TiB", "liter": "L", "litre": "L",
    "milliliter": "mL", "millilitre": "mL", "celsius": "C", "fahrenheit": "F",
    "kelvin": "K", "rankine": "R",
}
QUALIFIED_VOLUME = re.compile(r"(u\.?s\.?|u\.?k\.?)(?: (liquid|imperial))? (gallons?|pints?|quarts?)", re.I)
NUMBER = r"(?:[+-]?(?:[0-9]{1,19}(?:\.[0-9]{1,16})?|\.[0-9]{1,16})|(?:an?|one)\b)"
VALUE_AND_SOURCE = rf"(?P<value>{NUMBER})(?![\d.])\s*(?P<source>.*?)"
FORMS = (
    re.compile(rf"(?:convert|turn)\s+{VALUE_AND_SOURCE}\s+(?:to|into)\s+(?P<target>.+)", re.I),
    re.compile(rf"(?:exactly\s+)?how many\s+(?P<target>.+?)\s+(?:are|is)(?:\s+in)?\s+{VALUE_AND_SOURCE}", re.I),
    re.compile(rf"{VALUE_AND_SOURCE}\s+(?:in|to)\s+(?P<target>.+)", re.I),
)
NUMBER_ONLY = re.compile(r"[?.;,]\s*(?:(?:only|just) give the number|only the number|the number only|"
                         r"(?:give|use|reply with) (?:only digits|digits only)|"
                         r"give just the number|number only|digits only)\.?$", re.I)
VALUE_AND_UNIT = re.compile(r"^give only the result and unit:\s*", re.I)
RESULT_FIRST = re.compile(r"[?.;,]\s*give the result first\.?$", re.I)
IF_COMPLETE = re.compile(r"[?.;,]\s*answer only if enough information is provided\.?$", re.I)
ROUNDING = re.compile(r",?\s+(?:round(?:ed)? to|to) (\d{1,2}|one|two|three|four) decimal(?: places|s)\.?$", re.I)
PLACES = {"one": 1, "two": 2, "three": 3, "four": 4}

DISPLAY = {"byte": "bytes", "bit": "bits", "C": "°C", "F": "°F", "R": "°R",
           "US-gal": "U.S. liquid gallons", "UK-gal": "UK imperial gallons",
           "US-pt": "U.S. liquid pints", "UK-pt": "UK imperial pints",
           "US-qt": "U.S. liquid quarts", "UK-qt": "UK imperial quarts"}


def unit_code(text: str) -> str | None:
    unit = text.strip()
    temperature = re.fullmatch(r"(?:degrees?\s+|°\s*)(.+)", unit, flags=re.I)
    if temperature:
        scale = temperature[1]
        code = scale if scale in TEMPERATURES else WORDS.get(scale.casefold())
        return code if code in TEMPERATURES else None
    if unit in SYMBOLS:
        return unit
    volume = QUALIFIED_VOLUME.fullmatch(unit)
    if volume:
        system = volume[1].replace(".", "").upper()
        qualifier = "liquid" if system == "US" else "imperial"
        if volume[2] and volume[2].lower() != qualifier:
            return None
        kind = {"g": "gal", "p": "pt", "q": "qt"}[volume[3][0].lower()]
        return f"{system}-{kind}"
    unit = unit.casefold()
    if unit in AMBIGUOUS:
        return unit
    return WORDS.get(unit) or WORDS.get(unit.removesuffix("s"))


def answer_conversion(prompt: str) -> str | None:
    """Return an answer or clarification for supported forms, otherwise None."""
    text = VALUE_AND_UNIT.sub("", prompt.strip()).rstrip()
    if len(text) > 240:
        return None
    only_number = NUMBER_ONLY.search(text) is not None
    text = NUMBER_ONLY.sub("", text)
    text = RESULT_FIRST.sub("", text)
    text = IF_COMPLETE.sub("", text).rstrip("?. ")
    rounding = ROUNDING.search(text)
    places = 8
    if rounding:
        places = int(rounding[1]) if rounding[1].isdigit() else PLACES[rounding[1].lower()]
        if places > 12:
            return None
        text = text[:rounding.start()].rstrip()

    for form in FORMS:
        match = form.fullmatch(text)
        if match:
            break
    else:
        return None
    value, source_text, target_text = match["value"], match["source"], match["target"]
    target = unit_code(target_text)
    source = unit_code(source_text)
    if not target or (not source and source_text.strip().lower() not in {"", "degree", "degrees"}):
        return None

    if not source:
        if target in TEMPERATURES:
            return "What temperature scale is the starting value in?"
        return "What unit are you converting from?"
    if value.lower() in {"a", "an", "one"}:
        value = "1"
    try:
        number = convert(value, source, target, places)
    except ValueError as error:
        return str(error)
    if rounding:
        number = f"{Decimal(number):.{places}f}"
    return number if only_number else f"{number} {DISPLAY.get(target, target)}"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("prompt")
    args = parser.parse_args()
    answer = answer_conversion(args.prompt)
    if answer is None:
        parser.error("This phrasing or unit is outside the local calculator's supported forms.")
    print(answer)
