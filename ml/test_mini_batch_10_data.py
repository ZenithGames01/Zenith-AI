import json
from pathlib import Path
import re
import unittest

from build_mini_batch_10 import broad_examples, conversion_examples, examples, math_examples

ROOT = Path(__file__).parent
BATCH = ROOT / "mini-prompt-batch-10.jsonl"
DEVELOPMENT = ROOT / "mini-prompt-batch-10-development.json"
FRESH = ROOT / "mini-prompt-batch-10-checks.json"


def normalized(prompt):
    return re.sub(r"[^\w]+", " ", prompt.casefold()).strip()


def check_rows(path):
    return [row for group in json.loads(path.read_text(encoding="utf-8")).values() for row in group]


class Batch10DataTests(unittest.TestCase):
    def test_batch_contents_and_evaluation_separation(self):
        rows = [json.loads(line) for line in BATCH.read_text(encoding="utf-8").splitlines()]
        self.assertEqual(rows, [{"prompt": prompt, "response": reply} for prompt, reply in examples()])
        self.assertEqual([len(list(group())) for group in (math_examples, conversion_examples, broad_examples)],
                         [400, 252, 98])
        training = {normalized(row["prompt"]) for row in rows}
        self.assertEqual(len(training), 750)

        earlier_training = {
            normalized(json.loads(line)["prompt"])
            for path in ROOT.glob("mini-prompt-batch-*.jsonl") if path != BATCH
            for line in path.read_text(encoding="utf-8").splitlines()
        }
        foundations = json.loads((ROOT / "examples.json").read_text(encoding="utf-8"))
        earlier_training.update(normalized(prompt) for split in foundations.values() for prompt, _ in split)
        self.assertFalse(training & earlier_training)

        check_paths = [path for path in ROOT.glob("mini-prompt-batch-*-checks.json") if path != FRESH]
        check_paths.append(ROOT / "mini-prompt-batch-08-confirmation.json")
        earlier_checks = {normalized(row["prompt"]) for path in check_paths for row in check_rows(path)}
        development = {normalized(row["prompt"]) for row in check_rows(DEVELOPMENT)}
        fresh = {normalized(row["prompt"]) for row in check_rows(FRESH)}
        self.assertEqual((len(development), len(fresh)), (16, 48))
        self.assertFalse(training & (earlier_checks | development | fresh))
        self.assertFalse((development | fresh) & (earlier_training | earlier_checks))
        self.assertFalse(development & fresh)

    def test_check_patterns_accept_reference_answers(self):
        for row in check_rows(DEVELOPMENT) + check_rows(FRESH):
            if row["expected"].startswith("Ask "):
                continue
            with self.subTest(prompt=row["prompt"]):
                self.assertRegex(row["expected"], re.compile(r"\A(?:" + row["pattern"] + r")\Z", re.I))


if __name__ == "__main__":
    unittest.main()
