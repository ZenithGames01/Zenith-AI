"""Build 1,000 correction questions for Zenith Mini's next CPU training batch."""
from decimal import Decimal
from fractions import Fraction
import json
from pathlib import Path
from random import Random
from statistics import median

from mini_conversions import convert


def arithmetic():
    """Correct common calculation errors across eleven operations."""
    rng = Random(12072)
    for i in range(40):
        price, rate = 26 + 4 * i, (12, 15, 18, 22, 30, 35, 45, 55)[i % 8]
        discount = Decimal(price * rate) / 100
        total = 105 + 9 * i
        share = Decimal(rate * total) / 100
        points = rng.sample(range(8, 81), 4 if i % 3 else 5)
        ordered = sorted(points)
        median_step = "Use the middle value." if len(points) == 5 else "Average the two middle values."
        below, increase = 32 + i, 9 + (13 * i) % 70
        first = Decimal(32 + 23 * i) / 10
        second = Decimal(5 + 7 * i) / 20
        multiplier = 2 + i % 7
        denominator = 5 + i % 9
        numerator = 1 + i % (denominator - 1)
        group = denominator * (i + 8)
        length, width = 5 + i // 5, Decimal(11 + 3 * (i % 5)) / 4
        start_hour, start_minute, duration = 2 + i // 8, 31 + (i * 11) % 28, 12 + i % 23
        hour, minute = divmod(start_hour * 60 + start_minute + duration, 60)
        stock, sold, donated = 130 + i * 3, 21 + i % 17, 14 + i % 13
        coefficient, solution, offset = 3 + i % 7, 4 + i // 3, 9 + i % 11
        divisor, dividend = 3 + i % 13, 21 + i * 2
        remainder = Fraction(dividend, divisor)
        estimated = Decimal(round(remainder * 100)).scaleb(-2)
        problems = (
            (f"A jacket is marked ${price} and is {rate}% off. Someone says ${discount} is the final price. What is the actual sale price in dollars?",
             Decimal(price) - discount, f"Subtract the ${discount} discount from ${price}."),
            (f"What is {rate} percent of {total}?",
             share, f"Multiply {total} by {rate}/100."),
            (f"Find the median of these unsorted scores: {', '.join(map(str, points))}.",
             median(points), f"Sorted scores: {', '.join(map(str, ordered))}. {median_step}"),
            (f"An elevator starts at −{below} meters relative to ground level. It rises {increase} meters. What is its new elevation in meters?",
             increase - below, f"Add {increase} to −{below}."),
            (f"Calculate ({first} + {second}) × {multiplier}.", (first + second) * multiplier,
             f"Add inside the parentheses to get {first + second}, then multiply by {multiplier}."),
            (f"A set has {group} pieces. How many pieces is {numerator}/{denominator} of the set?",
             group // denominator * numerator, f"Divide {group} by {denominator} and multiply by {numerator}."),
            (f"A rectangular carpet is {length} meters long and {width} meters wide. Find the area in square meters.",
             length * width, f"Multiply the length by the width, {length} × {width}."),
            (f"A performance begins at {start_hour}:{start_minute:02d} p.m. and lasts {duration} minutes. When does it finish?",
             f"{hour}:{minute:02d} p.m.", f"Add {duration} minutes to the start time."),
            (f"A store has {stock} notebooks. It sells {sold} and donates {donated}. How many notebooks remain?",
             stock - sold - donated, f"Subtract both {sold} and {donated} from {stock}."),
            (f"Solve for x in {coefficient}x + {offset} = {coefficient * solution + offset}.",
             solution, f"Subtract {offset}, then divide by {coefficient}."),
            (f"Divide {dividend} by {divisor}. Round to two decimal places.",
             f"{estimated:.2f}", f"Round the exact quotient {dividend}/{divisor} to the nearest hundredth."),
        )
        for family, (prompt, answer, step) in enumerate(problems):
            if isinstance(answer, Decimal):
                answer = format(answer.normalize(), "f")
            elif isinstance(answer, float):
                answer = str(answer).removesuffix(".0")
            if family == 6 and i % 4 == 0:
                yield f"{prompt} Include the unit.", f"{answer} square meters"
            elif family == 7 and (i + family) % 3:
                yield f"{prompt} Give only the time.", answer
            elif (i + family) % 3:
                wording = ("Give only the number.", "Write the number only.", "Just the number, please.")[i % 3]
                yield f"{prompt} {wording}", str(answer)
            else:
                yield f"{prompt} Give the answer and one brief step.", f"{answer}\n{step}"


CONVERSION_FAMILIES = (
    ("m", "cm", "meters", "centimeters", "cm", "", "What is the starting length unit?", "0.027", "0.046", None),
    ("min", "s", "minutes", "seconds", "s", "", "What is the starting time unit?", "0.355", "0.465", None),
    ("C", "F", "°C", "degrees Fahrenheit", "°F", "", "What is the starting temperature scale?", "-24.575", "2.125", None),
    ("MB", "byte", "MB", "bytes", "bytes", "", "What is the starting data unit?", "0.065", "0.135", None),
    ("MiB", "byte", "MiB", "bytes", "bytes", "", "What is the starting data unit?", "0.0625", "0.4375", None),
    ("UK-qt", "mL", "UK imperial quarts", "milliliters", "mL", " quarts", "Do you mean U.S. liquid quarts or UK imperial quarts?", "0.245", "0.355", 2),
)


def conversion_pairs():
    """Pair each known measurement with a version missing a required unit."""
    for source, target, start_unit, end_unit, display, incomplete, clarification, start, delta, places in CONVERSION_FAMILIES:
        for i in range(24):
            amount = Decimal(start) + i * Decimal(delta)
            value = convert(str(amount), source, target, 8 if places is None else places)
            rounding = ""
            if places is not None:
                value = f"{Decimal(value):.{places}f}"
                rounding = " Round to two decimal places."
            spaced_unit = f" {start_unit}" if source != "C" else start_unit
            if i % 2:
                yield (f"I measured {amount}{spaced_unit}. What is that in {end_unit}?{rounding} Give the number and unit.",
                       f"{value} {display}")
            else:
                yield f"Please convert {amount}{spaced_unit} to {end_unit}.{rounding} Write just the number.", value
            yield (f"Please convert {amount}{incomplete} to {end_unit}.{rounding} Give only the number if you can.",
                   clarification)


def answerability_pairs():
    """Practice completing a question as soon as its essential input is supplied."""
    for i in range(14):
        price, rate = 42 + 4 * i, 10 + i * 5
        yield f"The sale tag shows {rate}% off the original price but I can't see the original price. What will I pay?", "What was the original price?"
        yield f"The sale tag shows {rate}% off the original price of ${price}. What will I pay before tax? Just the number.", str(Decimal(price * (100 - rate)) / 100)
        cost, count = (4 + i) * (3 + i // 4), 4 + i
        yield f"I paid ${cost} for identical tickets. How much did each ticket cost? I didn't include the quantity.", "How many tickets did you buy?"
        yield f"I paid ${cost} for {count} identical tickets. What was the cost in dollars per ticket? Only give the number.", str(cost // count)
        width, length = 4 + i % 7, 21 + i
        yield f"My rectangular floor is {length} meters long. Its width is missing. How much floor area is there?", "How wide is the floor?"
        yield f"My rectangular floor is {length} meters long and {width} meters wide. Give my floor area and include the unit.", f"{length * width} square meters"
        elapsed = 5 + i
        start = 19 + i * 2
        yield f"The clip starts {start} seconds into the video. How many seconds long is the clip? Its end time isn't listed.", "What second does the clip end at?"
        yield f"The clip starts at second {start} and ends at second {start + elapsed}. How many seconds long is it? Give only the number.", str(elapsed)


FACTS = (
    ("Mercury is the closest planet to the Sun", "Venus is the closest planet to the Sun", "Mercury is the closest planet to the Sun."),
    ("the equator divides Earth into northern and southern hemispheres", "the equator divides Earth into eastern and western hemispheres", "The equator divides Earth into the Northern and Southern Hemispheres."),
    ("a square has four right angles", "a square has three right angles", "A square has four right angles."),
    ("condensation changes gas into liquid", "condensation changes liquid into gas", "Condensation changes gas into liquid."),
    ("a thermometer measures temperature", "a thermometer measures distance", "A thermometer measures temperature."),
    ("Ottawa is the capital of Canada", "Toronto is the capital of Canada", "Ottawa is the capital of Canada."),
    ("Canberra is the capital of Australia", "Sydney is the capital of Australia", "Canberra is the capital of Australia."),
    ("a straight angle has 180 degrees", "a straight angle has 360 degrees", "A straight angle has 180 degrees."),
    ("a meter contains 100 centimeters", "a meter contains 1,000 centimeters", "A meter contains 100 centimeters."),
    ("a century spans 100 years", "a century spans 10 years", "A century spans 100 years."),
    ("the suffix in careful is -ful", "the suffix in careful is care-", "The suffix in ‘careful’ is ‘-ful.’"),
    ("quietly is an adverb in 'She spoke quietly'", "quietly is a noun in 'She spoke quietly'", "‘Quietly’ is an adverb in ‘She spoke quietly.’"),
    ("the plural of mouse is mice", "the plural of mouse is mices", "The plural of ‘mouse’ is ‘mice.’"),
    ("a simile can compare two things using like or as", "a simile never uses like or as", "A simile can compare two things using ‘like’ or ‘as.’"),
    ("a decimal point separates whole units from fractional digits", "a decimal point is a thousands separator", "A decimal point separates whole units from fractional digits."),
    ("a triangle has three sides", "a triangle has four sides", "A triangle has three sides."),
    ("a rectangle's perimeter is the distance around it", "a rectangle's perimeter is the area inside it", "Perimeter measures the distance around a shape."),
    ("multiplication comes before addition in 2 + 3 × 4", "addition comes before multiplication in 2 + 3 × 4", "Multiply 3 × 4 first, then add 2."),
    ("ice melting is a change from solid to liquid", "ice melting is a change from solid to gas", "Melting changes solid ice into liquid water."),
    ("thunder is the sound produced by lightning", "thunder is a kind of visible light", "Thunder is the sound produced by lightning."),
)


def short_answers():
    """Keep coding, source-based summaries, and school corrections in the mix."""
    locations = ("reading room", "art studio", "rec center", "school hall", "music room", "courtyard", "town library", "computer lab")
    activities = ("lesson", "show", "meeting", "practice", "workshop")
    days = ("Tuesday", "Wednesday", "Thursday", "Friday", "Saturday")
    for i in range(40):
        start, gap, stop = i + 3, 2 + i % 5, i + 18 + i % 7
        if i % 2:
            yield f"In Python, give only the output of `print(list(range({start}, {stop}, {gap}))[-1])`.", str(range(start, stop, gap)[-1])
        else:
            word = ("lamp", "cloud", "river", "stone", "sketch")[i % 5]
            yield f"What does Python print for `print(len('{word}' * {start}))`? Give only the output.", str(len(word) * start)
        location, activity, day = locations[i % 8], activities[i // 8], days[i % 5]
        count = 14 + 3 * i
        yield (f"Summarize in one sentence: The {location} moved the {activity} to {day}. All {count} reservations still count.",
               f"The {location} moved the {activity} to {day}, and all {count} reservations remain valid.")
        if i % 2:
            yield (f"Tell me whether the {activity} at the {location} is confirmed. The notice says it is awaiting approval for {day}.",
                   f"It is awaiting approval for {day}, so it has yet to be confirmed.")
        else:
            yield (f"How many seats will the {location} offer for the {day} {activity}? The note says registration is open but leaves out the capacity.",
                   f"The note leaves out the capacity. Do you have the seat count for the {activity}?")
    for true_statement, false_statement, correction in FACTS:
        yield f"Check this classroom note and correct it if needed: '{true_statement}'. Start with Yes or No.", f"Yes. {correction}"
        yield f"Check this classroom note and correct it if needed: '{false_statement}'. Start with Yes or No.", f"No. {correction}"


def examples():
    yield from arithmetic()
    yield from conversion_pairs()
    yield from answerability_pairs()
    yield from short_answers()


if __name__ == "__main__":
    rows = list(examples())
    if len(rows) != 1000 or len({prompt for prompt, _ in rows}) != 1000:
        raise ValueError("Batch 12 requires exactly 1,000 distinct prompts.")
    path = Path(__file__).with_name("mini-prompt-batch-12.jsonl")
    with path.open("w", encoding="utf-8") as output:
        for prompt, response in rows:
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=output)
