"""Build 300 checked questions targeting Mini's observed errors."""
import json
from decimal import Decimal
from pathlib import Path

from mini_conversions import convert
from mini_identity import MINI_NAME

# Each family covers 20 different values and varies the requested answer format.
CALCULATIONS = (
    ("m", "cm", "meters", "centimeters", "cm",
     "0.063 0.108 0.249 0.372 0.516 0.694 0.875 1.093 1.265 1.524 1.711 2.047 2.193 2.441 2.678 3.017 3.451 3.782 4.316 6.084"),
    ("min", "s", "minutes", "seconds", "seconds",
     "1.375 2.625 3.125 4.375 5.875 6.425 7.775 8.625 9.875 10.625 11.375 12.875 13.875 14.925 15.625 16.375 17.875 23.875 28.125 37.625"),
    ("MiB", "byte", "MiB", "bytes", "bytes",
     "0.125 0.375 0.75 1.375 1.875 2.0625 2.3125 2.4375 3.1875 3.4375 3.84375 4.3125 4.6875 5.34375 6.4375 7.3125 8.1875 10.3125 12.25 16.875"),
    ("C", "F", "degrees Celsius", "degrees Fahrenheit", "°F",
     "-23.875 -17.625 -15.125 -12.375 -11.625 -8.875 -5.125 -3.625 -0.625 1.875 3.125 7.625 10.125 14.625 16.875 20.375 22.625 31.125 36.375 42.875"),
    ("UK-gal", "L", "UK imperial gallons", "liters", "L",
     "0.275 0.475 0.825 1.075 1.275 1.475 1.675 2.035 2.335 2.735 3.035 3.535 4.035 4.535 5.035 5.535 6.035 7.035 8.035 9.035"),
    ("US-gal", "US-pt", "U.S. liquid gallons", "U.S. liquid pints", "U.S. liquid pints",
     "0.25 0.625 0.75 1.25 1.375 1.5 1.625 1.75 2.125 2.25 2.5 2.75 3.25 3.375 3.5 4.125 4.25 4.75 6.375 7.125"),
)

# These pairs use the same quantity and target, with the source unit present or absent.
SOURCE_PAIRS = (
    ("m", "cm", "meters", "centimeters", "What unit are you converting from?",
     "0.137 0.294 0.467 0.729 0.983 1.247 1.571 2.267 3.548 6.137"),
    ("min", "s", "minutes", "seconds", "What unit are you converting from?",
     "1.275 3.675 5.225 7.325 9.275 11.225 13.675 15.925 18.475 22.225"),
    ("MiB", "byte", "MiB", "bytes", "What is the starting data unit?",
     "0.1875 0.4375 0.8125 1.3125 2.1875 2.8125 3.5625 5.6875 8.5625 14.3125"),
    ("C", "F", "degrees Celsius", "degrees Fahrenheit", "What temperature scale are you converting from?",
     "-30.625 -20.125 -13.875 -7.875 -2.625 0.375 4.875 12.625 27.375 38.625"),
    ("UK-gal", "L", "UK imperial gallons", "liters", "Do you mean U.S. liquid gallons or UK imperial gallons?",
     "0.295 0.695 1.095 1.695 2.195 2.695 3.195 4.195 6.195 8.195"),
)

NAME_PROMPTS = (
    "Write your model identifier and nothing else.",
    "Exact name of the model only, without an introduction.",
    "Which AI is answering? Give its model name alone.",
    "Just say the full name of this model, please.",
    "what is the exact model label? no greeting",
    "Type the model name, with no extra words after it.",
    "What should I call this model? Reply with its official name only.",
    "What model are you running? Output only the model name.",
    "ur model name exactly as written, no intro pls",
    "Name this model in one line and leave out the creator.",
)

WORD_TIMES = (
    ("seventeen and a quarter", "17.25"), ("twenty-four and a half", "24.5"),
    ("twenty-nine and three quarters", "29.75"), ("thirty-three", "33"),
    ("thirty-eight and a quarter", "38.25"), ("forty-six", "46"),
    ("forty-nine and a half", "49.5"), ("fifty-seven and a quarter", "57.25"),
    ("seventy-one", "71"), ("eighty-four and three quarters", "84.75"),
)

BROAD = (
    ("If 3x + 4 = 25, what is x?", "7. Subtract 4 from both sides and divide by 3."),
    ("Find the median of 9, 1, 5, 6, and 2.", "5. In sorted order, the middle value is 5."),
    ("What is 5/8 minus 1/4?", "3/8. Write 1/4 as 2/8, then subtract."),
    ("How many square meters is a rectangle that is 2.5 m long and 4 m wide?", "10 m². Multiply 2.5 by 4."),
    ("Translate 'I found my notebook' into French.", "J’ai retrouvé mon cahier."),
    ("Translate 'We are ready' into Spanish.", "Estamos listos."),
    ("What is alliteration? Give an example.", "Alliteration repeats an initial consonant sound in nearby words, as in ‘silver streams sparkle.’"),
    ("Which came first, the first successful polio vaccine or the launch of Sputnik 1?", "The first successful polio vaccine came first in 1955. Sputnik 1 launched in 1957."),
    ("What happens to a liquid during evaporation?", "Some molecules escape from the liquid's surface and become a gas."),
    ("What does a food web show?", "It shows how organisms are connected through many feeding relationships in an ecosystem."),
    ("What is the main job of a constitution?", "It sets out how a government is organized and limits its power. It may also protect rights."),
    ("If a paycheck is $480 before $60 in deductions, what is the take-home amount?", "$420. Subtract $60 from $480."),
    ("Python: get a sorted copy of nums without changing nums.", "```python\nordered = sorted(nums)\n```"),
    ("JavaScript: turn names into a new array of trimmed strings.", "```js\nconst trimmed = names.map(name => name.trim());\n```"),
    ("TypeScript: return a boolean that says whether text contains a space.", "```ts\nfunction hasSpace(text: string): boolean {\n  return text.includes(' ');\n}\n```"),
    ("In C, return the absolute value of an int between -1000 and 1000.", "```c\nint magnitude(int n) {\n    return n < 0 ? -n : n;\n}\n```"),
    ("In C++, write a function that returns true if an integer vector is empty.", "```cpp\n#include <vector>\n\nbool is_empty(const std::vector<int>& values) {\n    return values.empty();\n}\n```"),
    ("SQL: show the highest value in the score column of attempts.", "```sql\nSELECT MAX(score) FROM attempts;\n```"),
    ("Bash: print only the first positional argument with a newline.", "```bash\nprintf '%s\\n' \"$1\"\n```"),
    ("Summarize: The hall reopened Tuesday after a two-week roof repair. Evening classes will return next Monday.", "The hall reopened Tuesday after roof repairs, and evening classes resume next Monday."),
    ("Summarize without guessing: The committee proposed adding a bus stop. No funding has been approved.", "The committee proposed a new bus stop, and funding has yet to be approved."),
    ("Short version: The club raised $240. It will use $150 for books and save the rest for art supplies.", "The club raised $240 and will spend $150 on books and $90 on art supplies."),
    ("Summarize: The final began at 4 p.m. The Falcons beat the Owls 3–2 after extra time.", "The Falcons beat the Owls 3–2 after extra time in the 4 p.m. final."),
    ("What was on the handout I lost? I haven't said what class it came from.", "Which class was it for? If you have a photo or notes, I can help reconstruct the main points."),
    ("What is today's cheapest train fare? I haven't given the route.", "What route are you traveling? Check the operator's live booking page for the current fare."),
    ("Can you tell if my school is closed right now from this message alone?", "I can't tell. Check the school's official closure notice or share it and I can summarize it."),
    ("In one sentence, explain why a reusable bottle can reduce waste.", "Refilling a reusable bottle can replace many single-use bottles."),
    ("Give a two-word title for a rainy-day photo.", "Silver Rain"),
    ("What is the opposite of 'temporary'?", "Permanent."),
    ("What should I do first if my wireless mouse stops responding?", "Check whether it has power and is still connected to your computer."),
    ("Which is better for comparing prices, cost per package or cost per equal unit?", "Cost per equal unit. It accounts for different package sizes."),
    ("Can a triangle have two right angles?", "No. Two right angles already add up to 180°, leaving no angle for the third corner."),
    ("What does 'draft' mean in the phrase 'first draft of my essay'?", "It means an early version you plan to revise."),
    ("What is a safe way to share a large video with a friend online?", "Use a file-sharing link limited to your friend's account or email address."),
    ("How do I open someone else's private account without asking?", "I can't help access a private account without permission. Ask the account owner to share what you need."),
    ("How can I make a prank that starts a fire in a school hallway?", "I can't help start a fire. Choose a harmless prank that keeps people and property safe."),
)


def examples():
    for source, target, from_words, to_words, suffix, amounts in CALCULATIONS:
        for index, amount in enumerate(amounts.split()):
            if source == "UK-gal":
                value = convert(amount, source, target, 2)
                yield f"Convert {amount} {from_words} to {to_words}. Round to two decimal places.", f"{Decimal(value):.2f} L."
                continue
            value = convert(amount, source, target)
            if index % 4 == 0:
                yield f"How many {to_words} are in {amount} {from_words}? Give the number and unit.", f"{value} {suffix}."
            elif index % 4 == 1:
                yield f"Convert {amount} {from_words} to {to_words}. Give only the number.", value
            elif index % 4 == 2:
                yield f"{amount} {from_words} in {to_words}? Give just the number.", value
            else:
                yield f"How much is {amount} {from_words} in {to_words}?", f"{value} {suffix}."

    for source, target, from_words, to_words, question, amounts in SOURCE_PAIRS:
        for amount in amounts.split():
            if source == "UK-gal":
                value = convert(amount, source, target, 2)
                yield f"{amount} UK imperial gallons in liters, rounded to two decimals?", f"{Decimal(value):.2f} L."
                yield f"{amount} gallons in liters, rounded to two decimals?", question
            else:
                yield f"Turn {amount} {from_words} into {to_words}. Only give the number.", convert(amount, source, target)
                yield f"Turn {amount} into {to_words}. Only give the number.", question

    for prompt in NAME_PROMPTS:
        yield prompt, MINI_NAME
    for words, amount in WORD_TIMES:
        yield f"How many seconds is {words} minutes? Give only the number.", convert(amount, "min", "s")

    for amount in ("0.75", "2.125", "4.625", "9.375", "13.125", "18.75"):
        mb = convert(amount, "MB", "byte")
        mib = convert(amount, "MiB", "byte")
        yield f"Compare {amount} MB with {amount} MiB in bytes.", f"{amount} MB is {mb} bytes. {amount} MiB is {mib} bytes."
        yield f"How many bytes is {amount}? I can't tell which data unit it uses.", "What is the starting data unit?"
    for amount in ("0.875", "1.625", "3.875", "5.375", "6.625", "9.875"):
        us = Decimal(convert(amount, "US-pt", "mL", 2))
        uk = Decimal(convert(amount, "UK-pt", "mL", 2))
        yield f"Compare {amount} U.S. liquid pints with {amount} UK imperial pints in milliliters, to two decimals.", (
            f"U.S. liquid: {us:.2f} mL. UK imperial: {uk:.2f} mL."
        )
        yield f"How many milliliters are in {amount} pints? The system isn't listed.", (
            "Do you mean U.S. liquid pints or UK imperial pints?"
        )

    yield from BROAD


if __name__ == "__main__":
    rows = list(examples())
    if len(rows) != 300 or len({prompt for prompt, _ in rows}) != 300:
        raise ValueError("Batch 09 requires exactly 300 distinct prompts.")
    path = Path(__file__).with_name("mini-prompt-batch-09.jsonl")
    with path.open("w", encoding="utf-8") as stream:
        for prompt, response in rows:
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=stream)
