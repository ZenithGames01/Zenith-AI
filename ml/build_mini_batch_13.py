"""Build 1,000 correction questions for Zenith Mini's next CPU training batch."""
from decimal import Decimal
from fractions import Fraction
import json
from pathlib import Path
from random import Random
from statistics import median

from mini_conversions import convert
from mini_identity import MINI_NAME


def arithmetic():
    """Practice common everyday calculations and correct plausible wrong answers."""
    rng = Random(13091)
    for i in range(20):
        price, percent = 64 + i * 7, (12, 15, 18, 25, 28, 35, 45)[i % 7]
        discount = Decimal(price * percent) / 100
        points = rng.sample(range(9, 95), 4 if i % 2 else 5)
        ordered = sorted(points)
        divisor = 3 + i % 6
        numerator = 1 + i % (divisor - 1)
        whole = divisor * (i + 5)
        negative, increase = 17 + i * 2, 29 + (i * 11) % 41
        first, second = Decimal(9 + i * 13) / 4, Decimal(21 + i * 7) / 20
        addend, factor, product = 30 + i, 3 + i % 7, 2 + i % 5
        dividend, denominator = 11 + 3 * i, 3 + i % 9
        quotient = Decimal(round(Fraction(dividend, denominator) * 100)).scaleb(-2)
        count, unit = 4 + i, Decimal(29 + 2 * i) / 4
        start, finish = 24 + i * 3, 36 + i * 4
        coefficient, answer, offset = 3 + i % 9, 4 + i, 5 + i % 8
        examples = (
            (f"A coat is ${price} before a {percent}% discount. The discount itself is ${discount}. What is the amount to pay in dollars?",
             Decimal(price) - discount, f"Subtract the ${discount} discount from the original ${price}."),
            (f"Find the median of {', '.join(map(str, points))}.", median(points),
             f"Sort the values into {', '.join(map(str, ordered))} and "
             + ("take the middle value." if len(points) == 5 else "average the two middle values.")),
            (f"Find {numerator}/{divisor} of {whole}.", whole // divisor * numerator,
             f"Divide {whole} by {divisor} and multiply by {numerator}."),
            (f"Start at negative {negative} and move {increase} steps in the positive direction. Where do you end?",
             increase - negative, f"Add {increase} to -{negative}."),
            (f"Calculate {first} − {second}.", first - second, f"Subtract {second} from {first}, lining up the decimal points."),
            (f"What is {addend} − {factor} × {product}?", addend - factor * product,
             f"Multiply {factor} by {product} first, then subtract that product from {addend}."),
            (f"Divide {dividend} by {denominator}. Round to two decimal places.", f"{quotient:.2f}",
             f"Round the quotient {dividend}/{denominator} to the nearest hundredth."),
            (f"A pack of {count} identical paintbrushes costs ${count * unit}. What does one paintbrush cost in dollars?",
             unit, f"Divide the total of ${count * unit} by {count}."),
            (f"A scene begins at second {start} and ends at second {finish}. A note adds these times. How long is the scene in seconds?",
             finish - start, f"Subtract the start time {start} from the end time {finish}."),
            (f"Solve for x in {coefficient}x − {offset} = {coefficient * answer - offset}.", answer,
             f"Add {offset} to both sides, then divide by {coefficient}."),
        )
        for index, (prompt, result, reason) in enumerate(examples):
            if isinstance(result, Decimal):
                result = format(result.normalize(), "f")
            elif isinstance(result, float):
                result = str(result).removesuffix(".0")
            if (index + i) % 4 == 0:
                yield f"{prompt} Give the answer and one short step.", f"{result}\n{reason}"
            else:
                suffix = ("Give only the number.", "Write the number only.", "Just the number, please.")[i % 3]
                yield f"{prompt} {suffix}", str(result)


def complete_or_clarify():
    """Pair exact answers with questions that omit the essential unit."""
    for i in range(25):
        length = Decimal(61 + 43 * i) / 1000
        duration = Decimal(335 + 415 * i) / 1000
        temp = Decimal(-1835 + 175 * i) / 100
        volume = Decimal(275 + 295 * i) / 1000
        if i % 2:
            size, storage = Decimal(15 + 37 * i) / 100, "MB"
        else:
            size, storage = Decimal(7 + 21 * i) / 64, "MiB"
        examples = (
            (f"How many centimeters are in {length} meters? Give just the number.", convert(str(length), "m", "cm"),
             f"How many centimeters are in {length}? Give just the number if possible.", "What unit is the starting length in?"),
            (f"How many seconds is {duration} minutes? Reply with only the number.", convert(str(duration), "min", "s"),
             f"How many seconds is {duration}? Reply with the number if you can.", "What is the starting time unit?"),
            (f"What is {temp}°C in Fahrenheit? Only give the number.", convert(str(temp), "C", "F"),
             f"What is {temp} in Fahrenheit? Only give the number if you know the original scale.", "What is the starting temperature scale?"),
            (f"How many bytes does a {size} {storage} file contain? Digits only.", convert(str(size), storage, "byte"),
             f"How many bytes are in {size}? The file size has no unit. Digits only.", "What is the starting data unit?"),
            (f"How many liters are in {volume} UK imperial gallons? Round to two decimal places.",
             f"{Decimal(convert(str(volume), 'UK-gal', 'L', 2)):.2f} L",
             f"How many liters are in {volume} gallons? The volume system is missing.", "Do you mean U.S. liquid gallons or UK imperial gallons?"),
        )
        for complete, answer, incomplete, question in examples:
            yield complete, answer
            yield incomplete, question


def source_grounding():
    """Correct summaries against supplied facts and withhold guesses about omitted details."""
    venues = ("town library", "school hall", "music room", "recreation center", "art studio", "theater", "youth center", "science club")
    events = ("practice", "workshop", "show", "meeting", "reading")
    days = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday")
    for i in range(40):
        venue, event = venues[i % 8], events[i // 8]
        old, new = days[i % 4], days[4 + i % 2]
        count, donated = 13 + 3 * i, 5 + i
        yield (f"The {venue} moved its {event} from {old} to {new}. All {count} reservations remain valid. Give one sentence preserving the move and reservation count.",
               f"The {venue} moved its {event} from {old} to {new}, and all {count} reservations remain valid.")
        yield (f"The {venue} proposed a {event} with {count} seats, and approval is pending. Correct a summary that says the event was approved.",
               f"The {venue} proposed a {event} with {count} seats, and approval is still pending.")
        yield (f"A club collected {count} books on {old} and gave {donated} to the {venue}. In one sentence, report how many it collected and how many it gave away.",
               f"The club collected {count} books on {old} and gave {donated} to the {venue}.")
        yield (f"The {venue} canceled its {new} {event}. The announcement gives no reason. Summarize this in one sentence.",
               f"The {venue} canceled its {new} {event} without giving a reason.")
        yield (f"My note says the {venue} will host a {event} on {new}, with {count} seats. Does the note mention a ticket price?",
               "The note leaves out the ticket price.")
        price = 2 + i % 9
        yield (f"My note says the {venue} will host a {event} on {new}. It lists {count} seats and tickets for ${price} each. What does one ticket cost?",
               f"${price}.")


def python_traces():
    """Give the exact output for eight basic Python operations."""
    for i in range(20):
        a, b, c, d = i + 4, i + 19, i + 3, 2 * i + 8
        word = ("rain", "map", "pond", "track", "brush")[i % 5]
        start, stop, skip = i + 2, i + 17 + i % 5, 2 + i % 6
        size = 2 + i % 7
        other = word * size if i % 2 == 0 else word * (size + 1)
        items = [a, b, c, d]
        traces = (
            (f"len('{word}' * {size})", len(word) * size),
            (f"list(range({start}, {stop}, {skip}))[-1]", range(start, stop, skip)[-1]),
            (f"{items}[1:3]", items[1:3]),
            (f"{items}[-2]", items[-2]),
            (f"{b + d} % {2 + i % 9}", (b + d) % (2 + i % 9)),
            (f"sum({items})", sum(items)),
            (f"'{word}' * {size} == '{other}'", (word * size) == other),
            (f"len(range({start}, {stop}, {skip}))", len(range(start, stop, skip))),
        )
        for expression, value in traces:
            wording = ("What does Python print for", "Give just the output of Python's", "Read this Python statement and give just the output of")[i % 3]
            yield f"{wording} `print({expression})`?", str(value)


# Each row has a false note and its one-sentence correction.
FACTS = (
    ("Mars is the closest planet to the Sun.", "Mercury is the closest planet to the Sun."),
    ("Uranus is the farthest planet from the Sun.", "Neptune is the farthest planet from the Sun."),
    ("New Zealand's capital is Auckland.", "New Zealand's capital is Wellington."),
    ("Australia's capital is Melbourne.", "Australia's capital is Canberra."),
    ("Canada's capital is Vancouver.", "Canada's capital is Ottawa."),
    ("A right angle is 45 degrees.", "A right angle is 90 degrees."),
    ("A straight angle is 90 degrees.", "A straight angle is 180 degrees."),
    ("A square has three sides.", "A square has four sides."),
    ("A triangle has four corners.", "A triangle has three corners."),
    ("A shape's perimeter measures the space inside it.", "A shape's perimeter measures the distance around it."),
    ("A meter has 10 centimeters.", "A meter has 100 centimeters."),
    ("An hour contains 100 minutes.", "An hour contains 60 minutes."),
    ("A liter has 100 milliliters.", "A liter has 1,000 milliliters."),
    ("An adjective describes a verb.", "An adjective describes a noun or pronoun."),
    ("Brought is the past tense of buy.", "Brought is the past tense of bring."),
    ("The plural of child is childs.", "The plural of child is children."),
    ("A synonym has an opposite meaning.", "A synonym has the same or a similar meaning."),
    ("The prefix re- can mean never.", "The prefix re- can mean again."),
    ("Evaporation changes gas into liquid.", "Evaporation changes liquid into gas."),
    ("Condensation changes liquid into gas.", "Condensation changes gas into liquid."),
    ("Freezing changes a solid into a liquid.", "Freezing changes a liquid into a solid."),
    ("Earth's rotation causes the Moon's phases.", "The Moon's phases change as it orbits Earth and we see different portions of its sunlit side."),
    ("A thermometer measures wind speed.", "A thermometer measures temperature."),
    ("A map scale measures how old the map is.", "A map scale relates map distances to real distances."),
    ("The equator divides Earth into eastern and western halves.", "The equator divides Earth into northern and southern halves."),
    ("A century lasts 10 years.", "A century lasts 100 years."),
    ("A decade lasts 100 years.", "A decade lasts 10 years."),
    ("The year 1776 is in the 17th century.", "The year 1776 is in the 18th century."),
    ("The year 1512 is in the 15th century.", "The year 1512 is in the 16th century."),
    ("The number 2 is odd.", "The number 2 is even."),
)


def school_and_identity():
    for incorrect, correct in FACTS:
        yield f"Correct this classroom note in one sentence. '{incorrect}'", correct
        yield f"Does this note need a correction? '{incorrect}' Start with Yes or No, then fix the error.", f"Yes. {correct}"
        yield f"Is this classroom note accurate? '{correct}' Give just Yes or No.", "Yes"
        yield f"Is this classroom note accurate? '{incorrect}' Give just Yes or No.", "No"
    for first in ("Tell me", "Write", "Give me", "Return", "Type"):
        for subject in ("your exact model name", "the full model name", "the official name of the model replying"):
            for ending in ("Use the name only.", "Leave off the greeting and extra words."):
                yield f"{first} {subject}. {ending}", MINI_NAME


def examples():
    yield from arithmetic()
    yield from complete_or_clarify()
    yield from source_grounding()
    yield from python_traces()
    yield from school_and_identity()


if __name__ == "__main__":
    rows = list(examples())
    if len(rows) != 1000 or len({prompt for prompt, _ in rows}) != 1000:
        raise ValueError("Batch 13 requires exactly 1,000 distinct prompts.")
    path = Path(__file__).with_name("mini-prompt-batch-13.jsonl")
    with path.open("w", encoding="utf-8") as output:
        for prompt, response in rows:
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=output)
