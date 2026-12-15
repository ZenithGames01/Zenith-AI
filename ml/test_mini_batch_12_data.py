import json
from pathlib import Path
import re
import unittest

from build_mini_batch_12 import answerability_pairs, arithmetic, conversion_pairs, examples, short_answers
from mini_calculator import answer_calculation

ROOT = Path(__file__).parent
BATCH = ROOT / "mini-prompt-batch-12.jsonl"
DEVELOPMENT = ROOT / "mini-prompt-batch-12-development.json"
FRESH = ROOT / "mini-prompt-batch-12-checks.json"


def normalized(prompt):
    return re.sub(r"[^\w]+", " ", prompt.casefold()).strip()


def groups(path):
    return json.loads(path.read_text(encoding="utf-8"))


def check_prompts(paths):
    return {normalized(row["prompt"]) for path in paths for rows in groups(path).values() for row in rows}


class Batch12DataTests(unittest.TestCase):
    def test_generated_data_and_evaluation_separation(self):
        dataset = [json.loads(line) for line in BATCH.read_text(encoding="utf-8").splitlines()]
        self.assertEqual(dataset, [{"prompt": question, "response": answer} for question, answer in examples()])
        self.assertEqual([len(list(group())) for group in (arithmetic, conversion_pairs, answerability_pairs, short_answers)],
                         [440, 288, 112, 160])
        new = {normalized(row["prompt"]) for row in dataset}
        self.assertEqual(len(new), 1000)
        old_training = {normalized(json.loads(line)["prompt"])
                        for path in ROOT.glob("mini-prompt-batch-*.jsonl") if path != BATCH
                        for line in path.read_text(encoding="utf-8").splitlines()}
        old_training.update(normalized(prompt) for split in groups(ROOT / "examples.json").values() for prompt, _ in split)
        old_checks = check_prompts([path for pattern in ("mini-prompt-batch-*-checks.json", "mini-prompt-batch-*-development.json")
                                    for path in ROOT.glob(pattern) if path not in (DEVELOPMENT, FRESH)])
        old_checks.update(check_prompts([ROOT / "mini-prompt-batch-08-confirmation.json"]))
        dev, fresh = check_prompts([DEVELOPMENT]), check_prompts([FRESH])
        self.assertEqual((len(dev), len(fresh)), (16, 48))
        self.assertFalse(new & (old_training | old_checks | dev | fresh))
        self.assertFalse((dev | fresh) & (old_training | old_checks))
        self.assertFalse(dev & fresh)

    def test_reference_labels_and_calculator_coverage(self):
        for path in (DEVELOPMENT, FRESH):
            for rows in groups(path).values():
                for row in rows:
                    if not row["expected"].startswith("Ask "):
                        self.assertIsNotNone(re.fullmatch(row["pattern"], row["expected"], re.I), row["prompt"])
        fresh = groups(FRESH)
        rows = fresh["Batch 12 fresh arithmetic"] + fresh["Batch 12 fresh conversions"]
        self.assertEqual(len(rows), 28)
        for row in rows:
            with self.subTest(prompt=row["prompt"]):
                answer = answer_calculation(row["prompt"])
                self.assertIsNotNone(answer)
                self.assertIsNotNone(re.fullmatch(row["pattern"], answer, re.I), answer)

    def test_summary_must_preserve_pending_approval(self):
        row = groups(FRESH)["Batch 12 fresh summaries"][1]
        answer = "The proposed 18-seat photography class has been approved but the vote is pending."
        self.assertIsNone(re.fullmatch(row["pattern"], answer, re.I))


if __name__ == "__main__":
    unittest.main()
