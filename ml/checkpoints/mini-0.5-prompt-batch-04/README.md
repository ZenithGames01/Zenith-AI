# Zenith Mini 0.5 prompt batch 04

This experimental LoRA adapter starts from [Batch 02](../mini-0.5-prompt-batch-02) and uses the same Qwen2.5-0.5B-Instruct base weights and [Apache 2.0 license](../mini-0.5-beta/LICENSE). The 3.3-minute CPU session used [50 new examples](../../mini-prompt-batch-04.jsonl), [20 matched pairs](../../mini-prompt-batch-04-pairs.jsonl), and 14 foundation examples.

| Check group | Batch 02 | Batch 04 |
| --- | ---: | ---: |
| Batch 01 regression | 4/6 | 2/6 |
| Batch 02 unseen | 2/8 | 3/8 |
| Batch 03 unseen | 5/10 | 4/10 |
| Batch 04 paired conversions | 1/5 | 1/5 |
| Batch 04 paired clarification | 0/5 | 0/5 |
| Total | 12/34 | 10/34 |

Batch 04 asked for the source unit when prompted to convert 19 to liters. It still guessed on several incomplete requests and lost two earlier passes, the 2 MiB byte count and the four-minute conversion. Both models correctly converted 2.83 meters to 283 centimeters in the new exact-format check. Batch 02 remains the higher-scoring checkpoint on these checks.

The evaluation ran greedy generation under the same prompt for both models. It used the [Batch 02](../../mini-prompt-batch-02-checks.json), [Batch 03](../../mini-prompt-batch-03-checks.json), and [Batch 04](../../mini-prompt-batch-04-checks.json) files.
