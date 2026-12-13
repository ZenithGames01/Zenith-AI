"""Calculate supported unit conversions from explicitly supplied units."""
import argparse
from decimal import Decimal, InvalidOperation, localcontext
from fractions import Fraction

# Factors point to a common unit within each dimension.
UNIT_GROUPS = (
    {"m": "1", "cm": ".01", "mm": ".001", "km": "1000", "in": ".0254", "ft": ".3048", "mi": "1609.344"},
    {"s": "1", "min": "60", "h": "3600", "day": "86400", "week": "604800"},
    {"byte": "1", "bit": ".125", "KB": "1000", "KiB": "1024", "MB": "1000000", "MiB": "1048576",
     "GB": "1000000000", "GiB": "1073741824", "TB": "1000000000000", "TiB": "1099511627776"},
    {"L": "1", "mL": ".001", "US-gal": "3.785411784", "UK-gal": "4.54609",
     "US-pt": ".473176473", "UK-pt": ".56826125", "US-qt": ".946352946", "UK-qt": "1.1365225"},
)
TEMPERATURES = {
    "C": (Fraction(1), Fraction("273.15")),
    "F": (Fraction(5, 9), Fraction("459.67")),
    "K": (Fraction(1), Fraction(0)),
    "R": (Fraction(5, 9), Fraction(0)),
}
AMBIGUOUS = {"gal": "gallon", "gallon": "gallon", "gallons": "gallon",
             "pt": "pint", "pint": "pint", "pints": "pint",
             "qt": "quart", "quart": "quart", "quarts": "quart"}


def convert(value: str, source: str | None, target: str, places: int = 8) -> str:
    """Return a rounded decimal string. Reject absent, ambiguous, or incompatible units."""
    if not source:
        raise ValueError("What unit are you converting from?")
    for unit in (source, target):
        if unit in AMBIGUOUS:
            name = AMBIGUOUS[unit]
            raise ValueError(f"Do you mean a U.S. liquid {name} or a UK imperial {name}?")
    if not 0 <= places <= 12:
        raise ValueError("Decimal places must be between 0 and 12.")
    try:
        number = Decimal(value)
    except InvalidOperation:
        raise ValueError("Enter a finite decimal value.") from None
    if not number.is_finite() or (number and not -18 <= number.adjusted() <= 18):
        raise ValueError("Enter a finite decimal between 1e-18 and 1e19 in absolute value, or zero.")
    if not number:
        number = Decimal(0)

    if source in TEMPERATURES and target in TEMPERATURES:
        from_scale, from_offset = TEMPERATURES[source]
        to_scale, to_offset = TEMPERATURES[target]
        kelvin = (Fraction(number) + from_offset) * from_scale
        if kelvin < 0:
            raise ValueError("The temperature is below absolute zero.")
        result = kelvin / to_scale - to_offset
    else:
        for group in UNIT_GROUPS:
            if source in group and target in group:
                result = Fraction(number) * Fraction(group[source]) / Fraction(group[target])
                break
        else:
            raise ValueError("Choose two supported units of the same kind.")

    with localcontext() as context:
        context.prec = 64
        rounded = Decimal(round(result * 10**places)).scaleb(-places)
        return format(rounded.normalize() if rounded else Decimal(0), "f")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("value")
    parser.add_argument("--from-unit")
    parser.add_argument("--to-unit", required=True)
    parser.add_argument("--places", type=int, default=8)
    parser.add_argument("--number-only", action="store_true")
    args = parser.parse_args()
    try:
        result = convert(args.value, args.from_unit, args.to_unit, args.places)
    except ValueError as error:
        parser.error(str(error))
    print(result if args.number_only else f"{result} {args.to_unit}")
