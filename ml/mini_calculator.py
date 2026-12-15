"""Answer supported single-step math requests with exact rational arithmetic."""
import ast
from decimal import Decimal, localcontext
from fractions import Fraction
import operator
import re
from statistics import median

from mini_convert_prompt import answer_conversion
from mini_number_words import SMALL, WORD_NUMBER, decimal_value

MAGNITUDE = r"(?:[0-9]{1,12}(?:\.[0-9]{1,8})?|\.[0-9]{1,8})"
NUMBER = rf"[+-]?{MAGNITUDE}"
AMOUNT = rf"(?:{NUMBER}|{WORD_NUMBER})"
NUMBER_ONLY = re.compile(
    r"[.?!,]\s*(?:(?:only |just )?(?:give|write|use|reply with|answer with) (?:only |just )?)?"
    r"(?:(?:only |just )?(?:the |that )?(?:final )?number(?: only)?|(?:only )?digits(?: only)?)\.?$",
    re.I,
)
WITH_UNIT = re.compile(r"[.?!,]\s*(?:give|write|include) (?:the |its )?(?:number and |answer with (?:its |the )?)?unit\.?$", re.I)
ROUND = re.compile(r"[.?!,]\s*round to (\d{1,2}|zero|one|two|three|four) decimal(?:s| places)\.?$", re.I)
ROUND_WORDS = {"zero": 0, "one": 1, "two": 2, "three": 3, "four": 4}
PREFIX = re.compile(r"^(?:please |can you )?(?:what (?:is|equals)|what's|how much is|calculate|compute|evaluate|find)\s+", re.I)
EXPLICIT_EXPRESSION = re.compile(
    r"^(?:(?:can you |please )?(?:evaluate|calculate|compute|check) (?:this |the )?"
    r"(?:expression|calculation|formula)|use this expression)\s*:\s*", re.I,
)
PROPOSED_RESULT = re.compile(rf"(?:is )?(?P<expression>.+?)\s*=\s*(?P<claimed>{NUMBER})", re.I)
SOURCE_REPLY = re.compile(r"(?:(?:i mean|it (?:is|was)|the (?:unit|scale) is)\s+)?([a-zA-Z°. -]{1,40})[.!]?", re.I)
NUMERIC_ANSWER = re.compile(r"^-?[0-9]")
NORMALIZE_SIGNS = str.maketrans({"−": "-", "×": "*", "÷": "/", "’": "'"})
OPERATIONS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
FRACTION_WORDS = {"half": 2, "third": 3, "quarter": 4, "fourth": 4, "fifth": 5,
                  "sixth": 6, "seventh": 7, "eighth": 8, "ninth": 9, "tenth": 10}
FRACTION_OF = re.compile(
    rf"(?:(?P<top>[0-9]{{1,6}})\s*/\s*(?P<bottom>[0-9]{{1,6}})|"
    rf"(?:(?P<count>{'|'.join(tuple(SMALL)[1:10])}|a) )?(?P<part>{'|'.join(FRACTION_WORDS)})s?) of (?P<value>{AMOUNT})",
    re.I,
)
PERCENT_OF = re.compile(rf"({NUMBER})\s*(?:%|percent) of ({AMOUNT})", re.I)
DISCOUNT = re.compile(
    rf"(?:a |an )?\$({NUMBER}) [a-z][a-z -]{{0,26}} (?:is on sale for |is discounted by |is )"
    rf"({NUMBER})\s*(?:%|percent)(?: off)?[.?]\s*(?:what (?:is the (?:sale|discounted) price|will you pay)(?: before tax)?)",
    re.I,
)
MEDIAN = re.compile(r"(?:the )?median of(?: these values:)? (.+)", re.I)
RECTANGLE = re.compile(
    rf"(?P<area>(?:the )?area of )?(?:a |the )?rectang(?:le|ular [a-z]+) (?:that )?(?:is |measures )?"
    rf"(?P<length>{NUMBER}) (?P<from_unit>m|meters?|metres?|cm|centimeters?|centimetres?|feet|ft)"
    rf"(?: long)? (?:by|and) (?P<width>{NUMBER}) (?P<width_unit>m|meters?|metres?|cm|centimeters?|centimetres?|feet|ft)(?: wide)?"
    r"(?:[.?]\s*(?P<request>what(?: is|'s) (?:its|the) area|find its area)(?: in square (?P<target>meters|metres|centimeters|centimetres|feet))?)?",
    re.I,
)
UNIT_PRICE = re.compile(
    rf"(?:a (?:box|set|pack) of )?({AMOUNT}) identical [a-z]+ costs? \$({NUMBER})[.?]\s*"
    r"(?:how many dollars per [a-z]+|what is the price per [a-z]+ in dollars|find the cost of one [a-z]+ in dollars)", re.I,
)
EQUATION = re.compile(rf"solve (?:for x in )?({NUMBER})?x\s*([+-])\s*({MAGNITUDE})\s*=\s*({NUMBER})(?: for x)?", re.I)
SIGNED_ADDITION = re.compile(rf"(?:add negative ({NUMBER}) (?:to|and positive) ({NUMBER})|"
                             rf"start at negative ({NUMBER}) and add ({NUMBER}))", re.I)
ROWS = re.compile(r"(?:a |the )?[a-z ]{1,30} has (\d{1,8}) rows of (\d{1,8}) (seats|chairs)[.?]\s*"
                  r"how many \3 are there(?: altogether| in total)?", re.I)
ELAPSED = re.compile(r"(?:a |the )?[a-z ]{1,30} starts at the (\d{1,8})-second mark(?: in a video)?[.?]\s*"
                     r"it (?:plays|runs|lasts) for (\d{1,8}) seconds[.?]\s*at what second does it end", re.I)
WORD_OPERATORS = re.compile(rf"({NUMBER})\s+(plus|minus|times|multiplied by|divided by)\s+({NUMBER})", re.I)
WORD_SYMBOLS = {"plus": "+", "minus": "-", "times": "*", "multiplied by": "*", "divided by": "/"}


def exact_expression(text):
    """Parse only numeric literals and the four basic arithmetic operators."""
    if not re.fullmatch(r"[0-9.()+*/\- ]+", text) or re.fullmatch(r"\d{4}-\d\d-\d\d", text):
        return None
    try:
        expression = ast.parse(text, mode="eval").body
    except (SyntaxError, RecursionError):
        return None
    if not isinstance(expression, ast.BinOp):
        return None

    def evaluate(node):
        if isinstance(node, ast.BinOp) and type(node.op) in OPERATIONS:
            value = OPERATIONS[type(node.op)](evaluate(node.left), evaluate(node.right))
            if max(value.numerator.bit_length(), value.denominator.bit_length()) > 192:
                raise ValueError
            return value
        if isinstance(node, ast.UnaryOp) and type(node.op) in (ast.UAdd, ast.USub):
            operand = evaluate(node.operand)
            return -operand if isinstance(node.op, ast.USub) else operand
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            literal = ast.get_source_segment(text, node)
            if literal and re.fullmatch(NUMBER, literal):
                return Fraction(literal)
        raise ValueError

    try:
        return evaluate(expression)
    except ValueError:
        return None


def format_number(value, places):
    with localcontext() as context:
        context.prec = 80
        if places is not None:
            rounded = Decimal(round(value * 10**places)).scaleb(-places)
            return f"{rounded:.{places}f}"
        for places in range(13):
            if 10**places % value.denominator == 0:
                exact = Decimal(value.numerator) / Decimal(value.denominator)
                return format(exact, "f")
    return str(value)


def word_problem(text):
    """Return a number and its unit only for a recognized, complete request."""
    if match := PERCENT_OF.fullmatch(text):
        return Fraction(match[1]) * Fraction(decimal_value(match[2])) / 100, ""
    if match := FRACTION_OF.fullmatch(text):
        share = (Fraction(int(match["top"]), int(match["bottom"])) if match["top"] else
                 Fraction(SMALL.get((match["count"] or "a").lower(), 1), FRACTION_WORDS[match["part"].lower()]))
        return share * Fraction(decimal_value(match["value"])), ""
    if match := DISCOUNT.fullmatch(text):
        price, discount = map(Fraction, match.groups())
        if price >= 0 and 0 <= discount <= 100:
            return price * (100 - discount) / 100, "dollars"
    if match := MEDIAN.fullmatch(text):
        values = re.split(r"\s*,\s*(?:and\s+)?|\s+and\s+", match[1], flags=re.I)
        if 2 <= len(values) <= 31 and all(re.fullmatch(NUMBER, value) for value in values):
            return median(map(Fraction, values)), ""
    if (match := RECTANGLE.fullmatch(text)) and (match["area"] or match["request"]):
        length, width = Fraction(match["length"]), Fraction(match["width"])
        units = {area_unit(value.lower()) for value in (match["from_unit"], match["width_unit"], match["target"]) if value}
        if len(units) == 1 and min(length, width) >= 0:
            return length * width, f"square {units.pop()}"
    if match := UNIT_PRICE.fullmatch(text):
        count = Fraction(decimal_value(match[1]))
        price = Fraction(match[2])
        if count > 0 and count.denominator == 1 and price >= 0:
            return price / count, "dollars"
    if match := EQUATION.fullmatch(text):
        coefficient = Fraction(match[1] or "1")
        if coefficient:
            return (Fraction(match[4]) - Fraction(match[2] + match[3])) / coefficient, ""
    if match := SIGNED_ADDITION.fullmatch(text):
        a, b = match.groups()[:2] if match[1] is not None else match.groups()[2:]
        if min(Fraction(a), Fraction(b)) >= 0:
            return Fraction(b) - Fraction(a), ""
    if match := ROWS.fullmatch(text):
        return Fraction(int(match[1]) * int(match[2])), match[3].lower()
    if match := ELAPSED.fullmatch(text):
        return Fraction(int(match[1]) + int(match[2])), "seconds"
    return None


def area_unit(unit):
    if unit in {"ft", "feet"}:
        return "feet"
    return "centimeters" if unit.startswith(("cm", "centi")) else "meters"


def answer_calculation(prompt: str) -> str | None:
    """Return a direct answer for a supported complete prompt or fall back to Mini."""
    text = prompt.strip().translate(NORMALIZE_SIGNS)
    if len(text) > 240 or "\n" in text or "\r" in text:
        return None
    converted = answer_conversion(text)
    if converted is not None:
        return converted
    number_only = NUMBER_ONLY.search(text) is not None
    text = WITH_UNIT.sub("", NUMBER_ONLY.sub("", text))
    rounding = ROUND.search(text)
    places = None
    if rounding:
        places = int(rounding[1]) if rounding[1].isdigit() else ROUND_WORDS[rounding[1].lower()]
        if places > 12:
            return None
        text = text[:rounding.start()]
    text = PREFIX.sub("", EXPLICIT_EXPRESSION.sub("", text)).rstrip(" ?!.").removesuffix("=").rstrip()
    text = re.sub(r"\s+is what number$", "", text, flags=re.I)
    if match := WORD_OPERATORS.fullmatch(text):
        text = f"{match[1]} {WORD_SYMBOLS[match[2].lower()]} {match[3]}"
    try:
        if proposal := PROPOSED_RESULT.fullmatch(text):
            value = exact_expression(proposal["expression"])
            if value is not None:
                number = format_number(value, places)
                if number_only:
                    return number
                if Fraction(number) == Fraction(proposal["claimed"]):
                    return f"{number}. The proposed result is correct."
                return f"{number}. The proposed result is incorrect."
        result = word_problem(text)
        if result is None:
            number = exact_expression(text)
            if number is None:
                return None
            result = number, ""
    except ZeroDivisionError:
        return "Division by zero is undefined."
    value, unit = result
    number = format_number(value, places)
    return f"{number} {unit}" if unit and not number_only else number


def answer_chat_calculation(messages: list[dict[str, str]]) -> tuple[str | None, bool]:
    """Try exact math and resolve a source-unit reply using the preceding turn."""
    current = messages[-1]
    if current["role"] != "user":
        return None, False
    text = current["content"]
    answer = answer_calculation(text)
    if answer is not None:
        return answer, NUMERIC_ANSWER.match(answer) is not None

    if len(messages) < 3 or not (detail := SOURCE_REPLY.fullmatch(text.strip())):
        return None, False
    question, clarification = messages[-3:-1]
    if question["role"] != "user" or clarification["role"] != "assistant":
        return None, False
    previous = question["content"].translate(NORMALIZE_SIGNS)
    expected = answer_conversion(previous)
    if expected is None or not expected.endswith("?") or clarification["content"].strip() != expected:
        return None, False
    return answer_conversion(previous, supplied_source=detail[1].strip().rstrip(".")), False
