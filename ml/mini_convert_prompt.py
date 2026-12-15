"""Answer narrowly supported conversion questions with exact local arithmetic."""
import argparse
from decimal import Decimal
import re

from mini_conversions import AMBIGUOUS, TEMPERATURES, UNIT_GROUPS, convert
from mini_number_words import WORD_NUMBER, decimal_value

SYMBOLS = {*TEMPERATURES, *AMBIGUOUS, *(unit for group in UNIT_GROUPS for unit in group)}
WORDS = {
    "meter": "m", "metre": "m", "centimeter": "cm", "centimetre": "cm",
    "millimeter": "mm", "millimetre": "mm", "kilometer": "km", "kilometre": "km",
    "inch": "in", "inches": "in", "foot": "ft", "feet": "ft", "mile": "mi",
    "second": "s", "secnd": "s", "minute": "min", "hour": "h", "day": "day", "week": "week",
    "byte": "byte", "bit": "bit", "kilobyte": "KB", "kibibyte": "KiB",
    "megabyte": "MB", "mebibyte": "MiB", "gigabyte": "GB", "gibibyte": "GiB",
    "terabyte": "TB", "tebibyte": "TiB", "liter": "L", "litre": "L",
    "milliliter": "mL", "millilitre": "mL", "celsius": "C", "fahrenheit": "F",
    "kelvin": "K", "rankine": "R",
}
QUALIFIED_VOLUME = re.compile(r"(u\.?s\.?|u\.?k\.?)(?: (liquid|imperial))? (gallons?|pints?|quarts?)", re.I)
NUMBER = rf"(?:[+-]?(?:[0-9]{{1,19}}(?:\.[0-9]{{1,16}})?|\.[0-9]{{1,16}})|{WORD_NUMBER})"
VALUE_AND_SOURCE = rf"(?P<value>{NUMBER})(?![\d.])\s*(?P<source>.*?)"
FORMS = (
    re.compile(rf"(?:convert|turn|change)\s+{VALUE_AND_SOURCE}\s+(?:to|into)\s+(?P<target>.+)", re.I),
    re.compile(rf"(?:exactly\s+)?how many\s+(?P<target>.+?)\s+(?:are|is)(?:\s+in)?\s+(?:exactly\s+)?{VALUE_AND_SOURCE}", re.I),
    re.compile(rf"how many\s+(?P<target>.+?)\s+in\s+{VALUE_AND_SOURCE}", re.I),
    re.compile(rf"(?:what is|what's)\s+{VALUE_AND_SOURCE}\s+in\s+(?P<target>.+)", re.I),
    re.compile(rf"{VALUE_AND_SOURCE}\s+is how many\s+(?P<target>.+)", re.I),
    re.compile(rf"(?:a|the) file is\s+{VALUE_AND_SOURCE}[?.]\s*what is its size in\s+(?P<target>.+)", re.I),
    re.compile(rf"{VALUE_AND_SOURCE}\s+(?:in|to)\s+(?P<target>.+)", re.I),
)
NUMBER_ONLY = re.compile(r"(?:[?.;,]\s*(?:(?:only|just) give the number|only the number|the number only|"
                         r"(?:give|use|write|reply with) (?:only digits|digits only|(?:only|just) the number|the number only)|"
                         r"just the number|number only|digits only|just numbr)|\s+just numbr)\.?$", re.I)
VALUE_AND_UNIT = re.compile(r"^give only the result and unit:\s*", re.I)
UNIT_FORMAT = re.compile(
    r"(?:[?.;,]\s*(?:only|give(?: only)?|write) the (?:number|result) and unit(?: please)?|"
    r"\s+and include the unit)\.?$", re.I,
)
RESULT_FIRST = re.compile(r"[?.;,]\s*give the result first\.?$", re.I)
IF_COMPLETE = re.compile(r"[?.;,]\s*(?:answer only if enough information is provided|"
                         r"(?:only give|reply with only) the number if (?:you have enough information|you can)|"
                         r"just the number if possible)\.?$", re.I)
ROUNDING = re.compile(r",?\s+(?:round(?:ed)? to|to) (\d{1,2}|one|two|three|four) decimal(?: places|s)\.?$", re.I)
VOLUME_DETAILS = re.compile(r"[?.]\s*i mean (.+?) and (.+?)\.?$", re.I)
UNSPECIFIED_VOLUME = re.compile(r"[?.]\s*the source (?:doesn't say|does not specify) which kind of (gallon|pint|quart)\.?$", re.I)
MISSING_UNIT = re.compile(r"(?:[?.]\s*nothing else was given|"
                          r"\s+but the (?:original|starting|source) unit (?:isn't|is not) (?:given|written down))\.?$", re.I)
PLACES = {"one": 1, "two": 2, "three": 3, "four": 4}
VOLUME_KIND = {"gal": "gallon", "pt": "pint", "qt": "quart"}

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


def qualified_volume(original: str | None, detail: str) -> str | None:
    candidate = unit_code(detail)
    if candidate and "-" in candidate:
        kind = VOLUME_KIND.get(candidate.split("-", 1)[1])
        if original == candidate or (kind is not None and AMBIGUOUS.get(original) == kind):
            return candidate
    return None


def answer_conversion(prompt: str, *, supplied_source: str | None = None) -> str | None:
    """Return an answer or clarification for supported forms, otherwise None."""
    text = VALUE_AND_UNIT.sub("", prompt.strip()).rstrip()
    if len(text) > 240:
        return None
    conditional_format = IF_COMPLETE.search(text)
    only_number = NUMBER_ONLY.search(text) is not None or (
        conditional_format is not None and "the number" in conditional_format[0].lower()
    )
    text = NUMBER_ONLY.sub("", text)
    text = UNIT_FORMAT.sub("", text)
    text = RESULT_FIRST.sub("", text)
    text = IF_COMPLETE.sub("", text)
    details = VOLUME_DETAILS.search(text)
    unspecified = UNSPECIFIED_VOLUME.search(text)
    missing = MISSING_UNIT.search(text)
    suffix = details or unspecified or missing
    if suffix:
        text = text[:suffix.start()]
    text = text.rstrip("?. ")
    rounding = ROUNDING.search(text)
    places = 8
    if rounding:
        places = int(rounding[1]) if rounding[1].isdigit() else PLACES[rounding[1].lower()]
        if places > 12:
            return None
        text = text[:rounding.start()].rstrip("?. ")

    for form in FORMS:
        match = form.fullmatch(text)
        if match:
            break
    else:
        return None
    value, source_text, target_text = match["value"], match["source"], match["target"]
    target = unit_code(target_text)
    source = unit_code(source_text)
    if details:
        source, target = qualified_volume(source, details[1]), qualified_volume(target, details[2])
        if not source or not target:
            return None
    if unspecified and AMBIGUOUS.get(source) != unspecified[1].lower():
        return None
    if missing and source:
        return None
    if not target or (not source and source_text.strip().lower() not in {"", "degree", "degrees"}):
        return None

    if supplied_source is not None:
        if source and source not in AMBIGUOUS:
            return None
        source = qualified_volume(source, supplied_source) if source else unit_code(supplied_source)
        if not source or source in AMBIGUOUS:
            return None
    if not source:
        if target in TEMPERATURES:
            return "What temperature scale is the starting value in?"
        return "What unit are you converting from?"
    try:
        number = convert(decimal_value(value), source, target, places)
    except ValueError as error:
        return str(error) if supplied_source is None else None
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
