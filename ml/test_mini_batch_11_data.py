import json
from pathlib import Path
import re
import unittest

from build_mini_batch_11 import arithmetic, conversions, examples, missing_details, short_examples
from mini_calculator import answer_calculation

ROOT = Path(__file__).parent
BATCH = ROOT / "mini-prompt-batch-11.jsonl"
DEV = ROOT / "mini-prompt-batch-11-development.json"
FRESH = ROOT / "mini-prompt-batch-11-checks.json"


def normalized(prompt):
    return re.sub(r"[^\w]+", " ", prompt.casefold()).strip()


def check_rows(path):
    return [row for group in json.loads(path.read_text(encoding="utf-8")).values() for row in group]


class Batch11DataTests(unittest.TestCase):
    def test_reproducible_curriculum_with_no_check_overlap(self):
        dataset = [json.loads(line) for line in BATCH.read_text(encoding="utf-8").splitlines()]
        self.assertEqual(dataset, [{"prompt": prompt, "response": reply} for prompt, reply in examples()])
        self.assertEqual([len(list(group())) for group in (arithmetic, conversions, missing_details, short_examples)],
                         [480, 300, 100, 120])
        prompts = {normalized(row["prompt"]) for row in dataset}
        self.assertEqual(len(prompts), 1000)
        previous = {normalized(json.loads(line)["prompt"])
                    for path in ROOT.glob("mini-prompt-batch-*.jsonl") if path != BATCH
                    for line in path.read_text(encoding="utf-8").splitlines()}
        foundations = json.loads((ROOT / "examples.json").read_text(encoding="utf-8"))
        previous.update(normalized(prompt) for split in foundations.values() for prompt, _ in split)
        prior_paths = [path for path in ROOT.glob("mini-prompt-batch-*-checks.json") if path != FRESH]
        prior_paths.extend(ROOT / name for name in ("mini-prompt-batch-08-confirmation.json", "mini-prompt-batch-10-development.json"))
        prior_checks = {normalized(row["prompt"]) for path in prior_paths for row in check_rows(path)}
        dev = {normalized(row["prompt"]) for row in check_rows(DEV)}
        fresh = {normalized(row["prompt"]) for row in check_rows(FRESH)}
        self.assertEqual((len(dev), len(fresh)), (16, 52))
        self.assertFalse(prompts & (previous | prior_checks | dev | fresh))
        self.assertFalse((dev | fresh) & (previous | prior_checks))
        self.assertFalse(dev & fresh)

    def test_reference_labels_and_calculator_answers(self):
        for row in check_rows(DEV) + check_rows(FRESH):
            if not row["expected"].startswith("Ask "):
                self.assertIsNotNone(re.fullmatch(row["pattern"], row["expected"], re.I), row["prompt"])

        fresh_groups = json.loads(FRESH.read_text(encoding="utf-8"))
        rows = fresh_groups["Batch 11 fresh arithmetic"] + fresh_groups["Batch 11 fresh conversions"]
        self.assertEqual(len(rows), 28)
        for row in rows:
            with self.subTest(prompt=row["prompt"]):
                reply = answer_calculation(row["prompt"])
                self.assertIsNotNone(reply)
                self.assertIsNotNone(re.fullmatch(row["pattern"], reply, re.I), reply)


if __name__ == "__main__":
    unittest.main()
