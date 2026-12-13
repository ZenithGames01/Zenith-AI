"""Recognize requests for the exact configured Mini model name."""
import re

MINI_NAME = "Zenith Mini 0.5"

WHO_ONLY = re.compile(
    r"(?:who are you|what model are you|what is your name|what is your model name) "
    r"(?:just|only) (?:the |your )?(?:model )?name(?: please)?",
)
NAME_ONLY = re.compile(
    r"(?:please )?(?:type |give |tell me |state )?(?:just |only )?"
    r"(?:(?:your |the )?(?:exact |full )?model name|name of your model)"
    r"(?: as written on your label| only| please| no greeting| no extra words)*",
)


def answer_identity(prompt: str) -> str | None:
    tokens = re.findall(r"[a-z0-9]+", prompt.lower().replace("what's", "what is"))
    aliases = {"r": "are", "u": "you", "ur": "your", "pls": "please"}
    words = " ".join(aliases.get(token, token) for token in tokens)
    if len(prompt) <= 120 and (WHO_ONLY.fullmatch(words) or NAME_ONLY.fullmatch(words)):
        return MINI_NAME
    return None
