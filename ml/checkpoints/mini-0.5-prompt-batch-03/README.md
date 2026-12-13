# Zenith Mini 0.5 prompt batch 03

This experimental LoRA adapter continues from the [Batch 02 adapter](../mini-0.5-prompt-batch-02) and uses the same Qwen2.5-0.5B-Instruct base weights. See the [Apache 2.0 license](../mini-0.5-beta/LICENSE).

The first run took 3.4 CPU minutes and used [50 new examples](../../mini-prompt-batch-03.jsonl), [46 checked repair drills](../../mini-prompt-batch-03-repair.jsonl), and 14 foundation examples. The saved Batch 03 trial used a lower learning rate, started from Batch 02 again, and replayed the 48 earlier repair drills alongside the new material. That run took 4.9 CPU minutes.

| Checkpoint | Batch 01 regression | Batch 02 unseen | Batch 03 unseen | Total |
| --- | ---: | ---: | ---: | ---: |
| Batch 02 | 4/6 | 2/8 | 5/10 | 11/24 |
| Batch 03 first run | 2/6 | 2/8 | 3/10 | 7/24 |
| Batch 03 replay | 3/6 | 2/8 | 3/10 | 8/24 |

Batch 02 remains the stronger checkpoint on the combined [earlier](../../mini-prompt-batch-02-checks.json) and [new](../../mini-prompt-batch-03-checks.json) generated-answer checks. Replay recovered the four-minute conversion, but it still got byte and imperial-volume conversions wrong and missed some questions with unspecified units.

The [standalone calculator](../../mini_conversions.py) uses explicit inputs and exact conversion factors. Its [tests](../../test_mini_conversions.py) cover 23 known-answer cases and six missing, ambiguous, or invalid inputs. The model scores above come from unaided generation.
