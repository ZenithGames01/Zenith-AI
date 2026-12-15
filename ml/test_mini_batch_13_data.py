import json
from pathlib import Path
import re
import unittest

from build_mini_batch_13 import arithmetic, complete_or_clarify, examples, python_traces, school_and_identity, source_grounding
from mini_calculator import answer_calculation

ROOT = Path(__file__).parent
BATCH = ROOT / "mini-prompt-batch-13.jsonl"
DEVELOPMENT = ROOT / "mini-prompt-batch-13-development.json"
FRESH = ROOT / "mini-prompt-batch-13-checks.json"


def normalize(prompt):
    return re.sub(r"[^\w]+", " ", prompt.casefold()).strip()


def questions(path):
    return [row for group in json.loads(path.read_text(encoding="utf-8")).values() for row in group]


class Batch13DataTests(unittest.TestCase):
    def test_generated_rows_and_evaluation_separation(self):
        dataset = [json.loads(line) for line in BATCH.read_text(encoding="utf-8").splitlines()]
        self.assertEqual(dataset, [{"prompt": prompt, "response": reply} for prompt, reply in examples()])
        families = (arithmetic, complete_or_clarify, source_grounding, python_traces, school_and_identity)
        self.assertEqual([len(list(family())) for family in families], [200, 250, 240, 160, 150])
        new_prompts = {normalize(row["prompt"]) for row in dataset}
        self.assertEqual(len(new_prompts), 1000)

        previous = {normalize(json.loads(line)["prompt"])
                    for path in ROOT.glob("mini-prompt-batch-*.jsonl") if path != BATCH
                    for line in path.read_text(encoding="utf-8").splitlines()}
        foundations = json.loads((ROOT / "examples.json").read_text(encoding="utf-8"))
        previous.update(normalize(prompt) for split in foundations.values() for prompt, _ in split)
        paths = [*ROOT.glob("mini-prompt-batch-*-checks.json"), *ROOT.glob("mini-prompt-batch-*-development.json"),
                 ROOT / "mini-prompt-batch-08-confirmation.json"]
        previous.update(normalize(row["prompt"]) for path in paths if path not in (DEVELOPMENT, FRESH)
                        for row in questions(path))
        dev = {normalize(row["prompt"]) for row in questions(DEVELOPMENT)}
        fresh = {normalize(row["prompt"]) for row in questions(FRESH)}
        self.assertEqual((len(dev), len(fresh)), (16, 48))
        self.assertFalse(new_prompts & (previous | dev | fresh))
        self.assertFalse(previous & (dev | fresh))
        self.assertFalse(dev & fresh)

    def test_reference_answers(self):
        for row in questions(DEVELOPMENT) + questions(FRESH):
            if not row["expected"].startswith("Ask "):
                self.assertIsNotNone(re.fullmatch(row["pattern"], row["expected"], re.I), row["prompt"])

        fresh = json.loads(FRESH.read_text(encoding="utf-8"))
        math = fresh["Batch 13 fresh arithmetic"] + fresh["Batch 13 fresh conversions"]
        self.assertEqual(len(math), 20)
        for row in math:
            with self.subTest(prompt=row["prompt"]):
                reply = answer_calculation(row["prompt"])
                self.assertIsNotNone(reply)
                self.assertIsNotNone(re.fullmatch(row["pattern"], reply, re.I), reply)

    def test_temperature_clarification_must_leave_the_source_scale_open(self):
        row = next(row for row in questions(FRESH) if row["expected"] == "Ask for the starting temperature scale.")
        self.assertIsNone(re.fullmatch(row["pattern"], "How many degrees Celsius did you start with?", re.I))
        self.assertIsNotNone(re.fullmatch(row["pattern"], "Is the starting value in Celsius or Kelvin?", re.I))

    def test_summary_accepts_a_paraphrase_of_the_missing_reason(self):
        row = next(row for row in questions(FRESH) if "The announcement gave no reason" in row["prompt"])
        reply = "The community garden canceled the workshop on Wednesday without explaining why."
        self.assertIsNotNone(re.fullmatch(row["pattern"], reply, re.I))
        self.assertIsNone(re.fullmatch(row["pattern"], reply.replace("without explaining why", "due to rain"), re.I))


if __name__ == "__main__":
    unittest.main()
