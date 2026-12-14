import json
from pathlib import Path
import re
import unittest

from build_mini_batch_09 import examples
from mini_convert_prompt import answer_conversion
from mini_identity import answer_identity


class Batch09DataTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(__file__).parent
        self.batch = self.root / "mini-prompt-batch-09.jsonl"

    def test_dataset_matches_generator_and_has_no_check_overlap(self):
        rows = [json.loads(line) for line in self.batch.read_text(encoding="utf-8").splitlines()]
        self.assertEqual(rows, [{"prompt": prompt, "response": answer} for prompt, answer in examples()])
        prompts = {row["prompt"] for row in rows}
        self.assertEqual((len(rows), len(prompts)), (300, 300))
        check_paths = [self.root / f"mini-prompt-batch-{number:02}-checks.json" for number in range(2, 10)]
        check_paths.append(self.root / "mini-prompt-batch-08-confirmation.json")
        checked = {
            row["prompt"]
            for path in check_paths
            for group in json.loads(path.read_text(encoding="utf-8")).values()
            for row in group
        }
        self.assertEqual(len(checked), 120)
        self.assertFalse(prompts & checked)
        prior = {
            json.loads(line)["prompt"]
            for path in self.root.glob("mini-prompt-batch-*.jsonl")
            if path != self.batch
            for line in path.read_text(encoding="utf-8").splitlines()
        }
        self.assertFalse(prompts & prior)
        self.assertFalse(checked.intersection(prior) & {
            row["prompt"]
            for group in self.fresh_checks().values()
            for row in group
        })

    def fresh_checks(self):
        source = self.root / "mini-prompt-batch-09-checks.json"
        return json.loads(source.read_text(encoding="utf-8"))

    def test_fresh_conversion_and_name_labels(self):
        groups = self.fresh_checks()
        rows = groups["Batch 09 fresh conversions"] + groups["Batch 09 fresh clarification and name"]
        self.assertEqual(len(rows), 20)
        for row in rows:
            prompt = row["prompt"]
            with self.subTest(prompt=prompt):
                reply = answer_identity(prompt) or answer_conversion(prompt)
                self.assertIsNotNone(reply)
                self.assertIsNotNone(re.fullmatch(row["pattern"], reply, re.I))


if __name__ == "__main__":
    unittest.main()
