import json
from pathlib import Path
import re
import unittest

from mini_convert_prompt import answer_conversion
from mini_identity import answer_identity


class LocalAnswerTests(unittest.TestCase):
    def test_conversion_and_name_checklists(self):
        for number in range(2, 7):
            path = Path(__file__).with_name(f"mini-prompt-batch-{number:02}-checks.json")
            groups = json.loads(path.read_text(encoding="utf-8"))
            for examples in groups.values():
                for example in examples:
                    prompt, pattern = example["prompt"], example["pattern"]
                    with self.subTest(checklist=number, prompt=prompt):
                        answer = answer_identity(prompt) or answer_conversion(prompt)
                        self.assertIsNotNone(answer)
                        self.assertIsNotNone(re.fullmatch(pattern, answer, re.I), answer)

    def test_unsupported_or_conflicting_requests_fall_through(self):
        for prompt in (
            "How many pints are in 5 U.S. gallons? I mean UK gallons and UK pints.",
            "How many pints are in 5 gallons? I mean UK gallons and UK quarts.",
            "How many seconds are in ninety-nine and a fifth minutes?",
            "Convert 5 seconds to minutes but the starting unit is not given.",
            "Convert two to minutes and tell me the news.",
            "Who are you, and can you help with my homework?",
        ):
            with self.subTest(prompt=prompt):
                self.assertIsNone(answer_identity(prompt) or answer_conversion(prompt))


if __name__ == "__main__":
    unittest.main()
