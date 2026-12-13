"""Parse a small, explicit vocabulary of English conversion amounts."""
from decimal import Decimal

SMALL = dict(zip(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(),
    range(20), strict=True,
))
TENS = dict(zip("twenty thirty forty fifty sixty seventy eighty ninety".split(), range(20, 100, 10), strict=True))
FRACTIONS = {"a half": Decimal("0.5"), "a quarter": Decimal("0.25"), "three quarters": Decimal("0.75")}
UNITS = "|".join(tuple(SMALL)[1:10])
INTEGER = rf"(?:{'|'.join(TENS)})(?:[- ](?:{UNITS}))?|{'|'.join(SMALL)}"
WORD_NUMBER = rf"(?:(?:{INTEGER})(?: and (?:{'|'.join(FRACTIONS)}))?|an?)\b"


def decimal_value(text: str) -> str:
    """Turn a recognized word amount into decimal text, leaving digit inputs intact."""
    lowered = text.lower()
    if lowered in {"a", "an"}:
        return "1"
    whole, _, fraction = lowered.partition(" and ")
    if whole in SMALL:
        integer = SMALL[whole]
    else:
        first, *remaining = whole.replace("-", " ").split()
        if first not in TENS:
            return text
        integer = TENS[first] + (SMALL[remaining[0]] if remaining else 0)
    return str(Decimal(integer) + FRACTIONS.get(fraction, Decimal(0)))
