"""Build 750 examples for Mini's arithmetic, formatting, and short-answer practice."""
from decimal import Decimal
import json
from pathlib import Path
import random

from mini_conversions import convert
from mini_identity import MINI_NAME


def math_examples():
    """Forty examples in each of ten arithmetic families."""
    rng = random.Random(719)
    for i in range(40):
        divisor = (2, 3, 4, 5, 8)[i % 5]
        numerator = i % (divisor - 1) + 1
        quotient = i + 4
        total = divisor * quotient
        price = 30 + i * 5
        discount = (10, 15, 20, 25, 30, 40, 50)[i % 7]
        middle = 4 + i
        values = [middle, middle - rng.randint(1, 6), middle + rng.randint(1, 14)]
        rng.shuffle(values)
        length, width = 2 + i // 4, (2, 4, 5, 8)[i % 4]
        factors = 2 + i // 5, 3 + i % 5
        percent = (5, 10, 15, 20, 25, 50, 75)[i % 7]
        base = 40 + 4 * i
        start = 17 + i
        duration = 4 + i % 11
        pack = 3 + i % 8
        cost = 2 + i // 8
        coefficient = 2 + i % 6
        offset = 3 + i % 7
        solution = 3 + i // 2
        negative, positive = 9 + i, 3 + i % 13
        fraction_prompt = f"What is {numerator}/{divisor} of {total}?"
        if (numerator, divisor) == (1, 4):
            fraction_prompt = f"What is a quarter of {total}?"

        problems = (
            (fraction_prompt, str(numerator * quotient), f"Divide {total} by {divisor}, then multiply by {numerator}."),
            (f"A bag costs ${price} before a {discount}% discount. What is its sale price in dollars?",
             str(Decimal(price * (100 - discount)) / 100), f"Multiply {price} by {(100 - discount)}%, the share still owed."),
            (f"Find the median of {', '.join(map(str, values))}.", str(middle),
             f"Sort the three values and choose the middle one, {middle}."),
            (f"A rectangle is {length} meters by {width} meters. What is its area in square meters?",
             str(length * width), f"Multiply the length {length} by the width {width}."),
            (f"There are {factors[0]} rows with {factors[1]} chairs per row. How many chairs are there?",
             str(factors[0] * factors[1]), f"Multiply {factors[0]} rows by {factors[1]} chairs per row."),
            (f"What is {percent}% of {base}?", str(Decimal(base * percent) / 100),
             f"Multiply {base} by {percent} and divide by 100."),
            (f"A speech starts {start} seconds into a video and lasts {duration} seconds. At what second does it end?",
             str(start + duration), f"Add the duration of {duration} seconds to {start} seconds."),
            (f"A box of {pack} identical markers costs ${pack * cost}. What is the price per marker in dollars?",
             str(cost), f"Divide ${pack * cost} by {pack} markers."),
            (f"Solve {coefficient}x + {offset} = {coefficient * solution + offset} for x.", str(solution),
             f"Subtract {offset} from both sides, then divide by {coefficient}."),
            (f"What is −{negative} plus {positive}?", str(positive - negative),
             f"Starting at −{negative}, move {positive} places to the right."),
        )
        for family, (prompt, answer, explanation) in enumerate(problems):
            if family == 3 and i % 4 == 1:
                yield prompt + " Give the number and unit.", f"{answer} square meters"
            elif (i + family) % 4 == 0:
                yield prompt + " Give the answer, then explain in one sentence.", f"{answer}. {explanation}"
            else:
                instruction = ("Just the number.", "Reply with the number only.", "Give only the number.")[i % 3]
                yield f"{prompt} {instruction}", answer


# Each family has 32 fully specified conversions and 10 matching incomplete questions.
CONVERSIONS = (
    ("m", "cm", "m", "centimeters", "cm", "", "What is the starting length unit?"),
    ("min", "s", "minutes", "seconds", "seconds", "", "What is the starting time unit?"),
    ("C", "F", "°C", "degrees Fahrenheit", "°F", "", "What temperature scale are you converting from?"),
    ("MiB", "byte", "MiB", "bytes", "bytes", "", "What is the starting data unit?"),
    ("MB", "byte", "MB", "bytes", "bytes", "", "What is the starting data unit?"),
    ("UK-gal", "L", "UK imperial gallons", "liters", "L", " gallons", "Do you mean U.S. liquid gallons or UK imperial gallons?"),
)


def conversion_examples():
    """Cover decimal place shifts, duration, temperature, bytes and gallon systems."""
    for index, (source, target, from_unit, to_unit, suffix, incomplete, question) in enumerate(CONVERSIONS):
        for i in range(32):
            amount = (
                Decimal(19 + 41 * i) / 1000,
                Decimal(169 + 53 * i) / 100,
                Decimal(-207 + 19 * i) / 10,
                Decimal(11 + 5 * i) / 64,
                Decimal(14 + 31 * i) / 100,
                Decimal(12 + 29 * i) / 100,
            )[index]
            quantity = f"{amount}{'' if source == 'C' else ' '}{from_unit}"
            rounding = " Round to two decimal places." if source == "UK-gal" else ""
            answer = convert(str(amount), source, target, 2 if rounding else 8)
            if rounding:
                answer = f"{Decimal(answer):.2f}"
            prompt = f"Convert {quantity} to {to_unit}.{rounding}"
            if i % 4 == 3:
                yield prompt + " Give the number and unit.", f"{answer} {suffix}"
            else:
                yield prompt + " Give the number only.", answer
            if i % 3 == 0 and i < 30:
                yield f"Convert {amount}{incomplete} to {to_unit}.{rounding} Give the number only.", question


CODE_TRACES = (
    ("len({value})", ("'map'", "'river'", "'laptop'", "'blue sky'"), (3, 5, 6, 8)),
    ("{value}[0]", ("[4, 9, 3]", "[12, 2]", "[7, 8]", "[23, 16, 19]"), (4, 12, 7, 23)),
    ("{value}[-1]", ("[6, 8, 2]", "[3, 1, 5]", "[17, 12]", "[18, 7, 11]"), (2, 5, 12, 11)),
    ("{value} % 4", ("11", "14", "19", "20"), (3, 2, 3, 0)),
    ("sum({value})", ("[2, 3, 9]", "[4, 4, 6]", "[11, 5]", "[9, 3, 7]"), (14, 14, 16, 19)),
    ("max({value})", ("[1, 8, 4]", "[6, 3, 9]", "[2, 7, 5]", "[20, 15, 18]"), (8, 9, 7, 20)),
    ("{value} // 3", ("7", "13", "23", "28"), (2, 4, 7, 9)),
    ("len(range({value}))", ("2", "6", "7", "12"), (2, 6, 7, 12)),
)

SCHOOL = (
    ("What does a plant root absorb from most soils?", "Water and dissolved minerals."),
    ("What is a habitat?", "A habitat is the natural place where an organism lives."),
    ("Why does an ice cube shrink as it melts on a plate?", "The solid ice turns into liquid water, so less solid ice remains."),
    ("What does a thermometer measure?", "Temperature."),
    ("What is condensation? Explain in one sentence.", "Condensation occurs when a gas changes into a liquid."),
    ("What force pulls falling objects toward Earth?", "Gravity."),
    ("What does an electrical insulator do?", "It resists the flow of electric charge."),
    ("What gas makes up most of dry air?", "Nitrogen."),
    ("Why can we see the Moon?", "Sunlight reflects from the Moon's surface toward Earth."),
    ("Which organ pumps blood through the body?", "The heart."),
    ("What is a verb? Give a simple example.", "A verb expresses an action or state. In ‘We walk home,’ the verb is ‘walk.’"),
    ("Is 'gentle' an adjective or a noun in 'a gentle breeze'?", "An adjective. It describes the breeze."),
    ("What does a synonym have in common with another word?", "It has the same or a very similar meaning."),
    ("What is the plural form of 'child'? Give only that word.", "children"),
    ("Give one adjective in 'The tiny turtle moved slowly.'", "tiny"),
    ("What does a topic sentence usually tell the reader?", "It introduces the main idea of a paragraph."),
    ("What is the past tense of 'teach'? Give only the word.", "taught"),
    ("Translate 'Good morning' into Spanish. Give only the translation.", "Buenos días"),
    ("What is a primary source in history? Give one example.", "It gives firsthand evidence from the event or time, such as a diary written during it."),
    ("What does a map scale compare?", "Distance on the map with distance on the ground."),
    ("What imaginary line divides Earth into the Northern and Southern Hemispheres?", "The equator."),
    ("Which is larger by surface area, Earth or the Moon?", "Earth."),
    ("Which century includes the year 1776?", "The 18th century."),
    ("What does chronological order mean?", "Events are arranged in the order they happened."),
    ("Which happened earlier, the first powered flight by the Wright brothers or the first Moon landing?", "The Wright brothers' first powered flight in 1903. The first Moon landing was in 1969."),
    ("What is the name for a government run by elected representatives?", "A representative democracy."),
    ("What does the denominator show in the fraction 3/7?", "It shows that the whole is divided into seven equal parts."),
    ("How many degrees are in a straight angle? Only the number.", "180"),
    ("What does perimeter measure?", "The total distance around a shape."),
    ("Does a square have four right angles? Answer in one short sentence.", "Yes, a square has four right angles."),
)

SHORT_ANSWERS = (
    ("Type the precise name of the AI model, with no surrounding text.", MINI_NAME),
    ("What's the full name of this assistant model? Return the model name by itself.", MINI_NAME),
    ("Answer only with the official name of the model being used here.", MINI_NAME),
    ("Copy the name of your AI model exactly, with no extra words.", MINI_NAME),
    ("What is 2,000 in bytes? The starting unit is missing.", "What is the starting data unit?"),
    ("How many liters is a half quart? The note omits the system.", "Do you mean a U.S. liquid quart or a UK imperial quart?"),
    ("What's 22.8 in Kelvin? I left out its original scale.", "What is the starting temperature scale?"),
    ("I measured 34 and need inches. What do you need to know?", "What unit was the measurement made in?"),
    ("How long did the train ride take? I only know it started at 3 p.m.", "What time did the train ride end?"),
    ("Who won my school's debate yesterday? I haven't shared the result.", "I can't verify the result from your message. If you share the announcement, I can summarize it."),
    ("How much change should I get? The price was $14.", "How much did you pay?"),
    ("Will this afternoon's outdoor club meeting go ahead? There is no announcement in the message.", "I can't verify whether it will go ahead. Check the club's official announcement."),
)


def broad_examples():
    """Cover 32 code traces, 24 summaries, 30 school questions and 12 short replies."""
    for template, values, results in CODE_TRACES:
        for literal, result in zip(values, results, strict=True):
            expression = template.format(value=literal)
            yield f"What does Python print for `print({expression})`? Give only the output.", str(result)
    for day, item, group in (
        ("Monday", "guitars", "music club"), ("Tuesday", "maps", "hiking club"),
        ("Wednesday", "paints", "art class"), ("Thursday", "books", "reading group"),
        ("Friday", "models", "science class"), ("Saturday", "tools", "garden club"),
    ):
        yield (f"Summarize this in one sentence: The {group} got new {item} on {day}. Members can borrow them next week.",
               f"The {group} received new {item} on {day}, and members can borrow them next week.")
        yield (f"Give a one-sentence summary: The {group} proposed a display of {item} for {day}. The principal has yet to approve it.",
               f"The {group} proposed a {day} display of {item}, and the principal's approval is pending.")
    for place, activity, day in (
        ("library", "reading workshop", "Tuesday"), ("pool", "swimming lesson", "Thursday"),
        ("gym", "basketball practice", "Friday"), ("gallery", "drawing class", "Monday"),
        ("theater", "rehearsal", "Wednesday"), ("park", "nature walk", "Saturday"),
    ):
        yield (f"Summarize: Repairs closed the {place} last week. The {activity} will resume {day}.",
               f"The {activity} will resume {day} after repairs closed the {place} last week.")
        yield (f"Summarize without adding details: The {activity} at the {place} finished early on {day}. The message gave no reason.",
               f"The {activity} at the {place} ended early on {day}, and the reason is unknown.")
    yield from SCHOOL
    yield from SHORT_ANSWERS


def examples():
    yield from math_examples()
    yield from conversion_examples()
    yield from broad_examples()


if __name__ == "__main__":
    rows = list(examples())
    if len(rows) != 750 or len({prompt for prompt, _ in rows}) != 750:
        raise ValueError("Batch 10 requires exactly 750 distinct prompts.")
    path = Path(__file__).with_name("mini-prompt-batch-10.jsonl")
    with path.open("w", encoding="utf-8") as stream:
        for prompt, response in rows:
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=stream)
