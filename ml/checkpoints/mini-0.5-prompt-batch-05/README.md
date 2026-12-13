# Zenith Mini 0.5 prompt batch 05

This experimental LoRA adapter continues from [Batch 02](../mini-0.5-prompt-batch-02) and uses the same Qwen2.5-0.5B-Instruct base weights and [Apache 2.0 license](../mini-0.5-beta/LICENSE). The CPU session completed 94 steps over [50 new examples](../../mini-prompt-batch-05.jsonl), [30 drills using checked calculations](../../mini-prompt-batch-05-drills.jsonl), and 14 foundation examples.

| Checkpoint | Unaided | With local calculator | New Batch 05 questions with calculator |
| --- | ---: | ---: | ---: |
| Batch 02 | 14/44 | 37/44 | 9/10 |
| Batch 05 | 11/44 | 35/44 | 9/10 |

Batch 02 scored higher in both modes. The [local calculator](../../mini_convert_prompt.py) handled 30 of the 44 questions and passed all 30. It returned 11,272,192 bytes for 10.75 MiB, honored number-only formatting, and asked for the starting scale when a Fahrenheit conversion omitted it. Unsupported phrasing goes to Mini. For example, the calculator does not parse the amount “twenty and a half” written in words.

The comparison used the earlier Batch 02, 03, and 04 checks and ten [new Batch 05 questions](../../mini-prompt-batch-05-checks.json). Local calculator verification runs through `ml/verify_mini.py --calculator`. The standalone prompt tests are in [test_mini_convert_prompt.py](../../test_mini_convert_prompt.py).
