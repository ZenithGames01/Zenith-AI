"""Build 1,000 targeted examples for Mini's next training batch."""
from decimal import Decimal
from fractions import Fraction
import json
from pathlib import Path
import random
from statistics import median

from mini_conversions import convert


def arithmetic():
    """Teach twelve operations, with short checks of the calculation when requested."""
    rng = random.Random(11036)
    for index in range(40):
        a, b, c, d = rng.sample(range(3, 63), 4)
        price = 18 + 3 * index
        rate = (10, 12, 15, 18, 20, 24, 25, 30, 35, 40)[index % 10]
        denominator = 3 + index % 8
        numerator = 1 + index % (denominator - 1)
        whole = denominator * (index + 3)
        width = Decimal(5 + index % 8) / 2
        length = 4 + index // 4
        grams = 80 + 7 * index
        values = (a, b, c) if index % 2 else (a, b, c, d)
        start_hour, start_minute = 1 + index // 6, 22 + (index * 13) % 38
        minutes = 7 + index % 22
        hour, minute = divmod(start_hour * 60 + start_minute + minutes, 60)
        count, unit_price = 5 + index % 8, 3 + index // 7
        coefficient = 2 + index % 7
        solution, offset = index // 3 + 2, 4 + index % 9
        median_rule = "Use the middle value." if len(values) == 3 else "Average the two middle values."
        questions = (
            (f"A backpack normally costs ${price}. The shop takes {rate}% off. What is the price in dollars before tax?",
             Decimal(price * (100 - rate)) / 100, f"Multiply {price} by {100 - rate}%."),
            (f"A bag contains {grams} grams of mix. Find {rate}% of the mix in grams.",
             Decimal(grams * rate) / 100, f"Multiply {grams} by {rate}, then divide by 100."),
            (f"What number is {numerator}/{denominator} of {whole}?",
             whole // denominator * numerator, f"Divide {whole} by {denominator}, then multiply by {numerator}."),
            (f"Find the median of these values: {', '.join(map(str, values))}.",
             median(values), f"Sorted values: {', '.join(map(str, sorted(values)))}. {median_rule}"),
            (f"A rectangular mat measures {length} meters by {width} meters. Find its area in square meters.",
             length * width, f"Multiply {length} by {width}."),
            (f"A set of {count} identical pens costs ${count * unit_price}. Find the cost of one pen in dollars.",
             unit_price, f"Divide {count * unit_price} by {count}."),
            (f"The recording starts at {start_hour}:{start_minute:02d} p.m. and runs for {minutes} minutes. When does it end?",
             f"{hour}:{minute:02d} p.m.", f"Add {minutes} minutes to the start time."),
            (f"Find x if {coefficient}x minus {offset} equals {coefficient * solution - offset}.",
             solution, f"Add {offset} to both sides, then divide by {coefficient}."),
            (f"Add negative {a} and positive {b}.", b - a, f"Start at -{a} and move {b} places to the right."),
            (f"What is ({a} + {b}) × {2 + index % 5}?", (a + b) * (2 + index % 5),
             f"Add the numbers in parentheses to get {a + b}, then multiply."),
            (f"There are {a + b + c} chairs. The team sets up {a}, then sets up {b} more. How many chairs still need to be set up?",
             c, f"Subtract {a} and {b} from {a + b + c}."),
            (f"What is {a} divided by {b}? Give the simplified fraction.", str(Fraction(a, b)),
             f"Reduce {a}/{b} by dividing by the greatest common divisor."),
        )
        for family, (prompt, answer, explanation) in enumerate(questions):
            if isinstance(answer, (Decimal, float)):
                answer = str(answer).removesuffix(".0")
            if (index + family) % 3 == 0:
                yield f"{prompt} Give the answer and one short calculation step.", f"{answer}\n{explanation}"
            elif family == 6:
                yield f"{prompt} Give just the time.", str(answer)
            elif family == 11:
                yield prompt, str(answer)
            elif family == 4 and index % 2 == 0:
                yield f"{prompt} Give the number and unit.", f"{answer} square meters"
            else:
                suffix = ("Give just the number.", "Reply with only the number.", "Use only the number.")[index % 3]
                yield f"{prompt} {suffix}", str(answer)


CONVERSIONS = (
    ("m", "cm", "meters", "centimeters", "cm", "", "What is the starting length unit?", "0.017", "0.034"),
    ("min", "s", "minutes", "seconds", "seconds", "", "What is the starting time unit?", "0.285", "0.315"),
    ("C", "F", "degrees Celsius", "degrees Fahrenheit", "°F", "", "What temperature scale are you converting from?", "-28.95", "1.75"),
    ("F", "C", "degrees Fahrenheit", "degrees Celsius", "°C", "", "What temperature scale are you converting from?", "-8.05", "3.15"),
    ("MiB", "byte", "MiB", "bytes", "bytes", "", "What is the starting data unit?", "0.078125", "0.234375"),
    ("UK-pt", "mL", "UK imperial pints", "milliliters", "mL", " pints", "Do you mean U.S. liquid pints or UK imperial pints?", "0.195", "0.295"),
)


def conversions():
    """Use exact conversion factors for complete examples and pair missing details."""
    for source, target, from_unit, to_unit, label, ambiguous, question, start, step in CONVERSIONS:
        for i in range(32):
            amount = Decimal(start) + i * Decimal(step)
            round_to = 2 if source in {"F", "UK-pt"} else None
            value = convert(str(amount), source, target, 8 if round_to is None else round_to)
            rounding = ""
            if round_to is not None:
                value = f"{Decimal(value):.2f}"
                rounding = " Round to two decimals."
            if i % 2 == 0:
                yield f"{amount} {from_unit} in {to_unit}?{rounding} Give just the number.", value
            else:
                yield f"How much is {amount} {from_unit} in {to_unit}?{rounding} Give the number and unit.", f"{value} {label}"
            if i < 18:
                yield f"{amount}{ambiguous} in {to_unit}?{rounding} Give just the number.", question


def missing_details():
    """Practice asking for the specific operand needed to finish a calculation."""
    for i in range(20):
        yield f"What is the sale price of a ${23+i*4} bag? The discount percentage wasn't included.", "What is the discount percentage?"
        yield f"A rectangle is {3+i} meters long. What is its area? The width was left out.", "How wide is the rectangle?"
        yield f"A video begins at {2+i//5}:{17+i:02d} p.m. What time will it end? The duration wasn't given.", "How long is the video?"
        yield f"A collection of identical notebooks costs ${34+i*3}. What does one cost? The quantity is missing.", "How many notebooks are included?"
        yield f"What is {3+i*2}% of my total? I forgot to say what the total is.", "What is the total amount?"


def short_examples():
    """Rehearse code traces and keeping essential facts in summaries."""
    places = ("library", "school gym", "arts center", "pool", "science lab", "clubhouse")
    events = ("workshop", "meeting", "practice", "class", "show", "rehearsal", "session", "contest", "exhibit", "fair")
    for index in range(30):
        a, b = index + 2, 35 - index
        other = a if index % 2 == 0 else b
        yield f"Follow this Python code and give only its printed output: `print('go' * {a} == 'go' * {other})`.", str(a == other)
        yield f"What does this Python expression print? `print([{a}, {b}, {a + b}][1:3])`", str([b, a + b])
        place, event = places[index % 6], events[index // 3]
        count = 11 + 2 * index
        article = "an" if event == "exhibit" else "a"
        yield (f"Summarize in a sentence: The {place} postponed the {event} until Friday. All {count} registrations will carry over.",
               f"The {place} postponed the {event} to Friday, and all {count} registrations carry over.")
        yield (f"Summarize this notice: On Tuesday, the {place} proposed {article} {event} with {count} spaces. Approval is still pending.",
               f"On Tuesday, the {place} proposed {article} {event} with {count} spaces, and approval is pending.")


def examples():
    yield from arithmetic()
    yield from conversions()
    yield from missing_details()
    yield from short_examples()


if __name__ == "__main__":
    rows = list(examples())
    if len(rows) != 1000 or len({prompt for prompt, _ in rows}) != 1000:
        raise ValueError("Batch 11 requires exactly 1,000 distinct prompts.")
    path = Path(__file__).with_name("mini-prompt-batch-11.jsonl")
    with path.open("w", encoding="utf-8") as output:
        for prompt, response in rows:
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=output)
