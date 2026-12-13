"""Rehearse exact-name formatting while preserving source-scale clarification."""
import json
from pathlib import Path

from mini_conversions import convert
from mini_identity import MINI_NAME

NAME_QUESTIONS = (
    "What model is this? Type the name and nothing else.",
    "Respond with your exact model name, without an introduction.",
    "Which model are you? Just give its name.",
    "Give only the official name of your model.",
    "what model do u run? name only",
    "whats ur model called, only the name thanks",
    "In plain text, write your full model name only.",
    "What is the exact name of the model answering me? Name only.",
    "One line with the model name and no other words.",
    "Type only the name on your model label.",
    "What model am I talking to? I only want its name.",
    "Who is answering my question? Reply with the model name alone.",
    "what ai model is this, no greeting just name",
    "Provide the model name without adding the company name.",
    "Print your exact model name with nothing before or after it.",
    "Name your model. Respond with just that name.",
)


def examples():
    for prompt in NAME_QUESTIONS:
        yield prompt, MINI_NAME
    for value in ("-8.625", "-3.125", "4.625", "11.825"):
        yield f"Convert {value} to Fahrenheit. Only the number.", "What temperature scale are you converting from?"
        yield f"Convert {value}°C to Fahrenheit. Only the number.", convert(value, "C", "F")


if __name__ == "__main__":
    path = Path(__file__).with_name("mini-prompt-batch-08-name-repair.jsonl")
    with path.open("w", encoding="utf-8") as stream:
        for prompt, response in examples():
            print(json.dumps({"prompt": prompt, "response": response}, ensure_ascii=False), file=stream)
