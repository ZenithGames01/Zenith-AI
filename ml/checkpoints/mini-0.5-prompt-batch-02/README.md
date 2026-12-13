# Zenith Mini 0.5 prompt batch 02

This experimental LoRA adapter continues from the [Batch 01 adapter](../mini-0.5-prompt-batch-01) and uses the same Qwen2.5-0.5B-Instruct base weights. See the [Apache 2.0 license](../mini-0.5-beta/LICENSE).

The first CPU pass took 3.5 minutes and used [50 new examples](../../mini-prompt-batch-02.jsonl), [48 repair drills](../../mini-prompt-batch-02-repair.jsonl), and 14 foundation examples. The selected checkpoint adds a 1.8-minute second pass over the repair and foundation examples.

| Checkpoint | Batch 01 misses | New questions |
| --- | ---: | ---: |
| Batch 01 | 0/6 | 1/8 |
| Batch 02 first pass | 2/6 | 2/8 |
| Batch 02 focused pass | 4/6 | 2/8 |

The [generated-answer check](../../mini-prompt-batch-02-checks.json) grades numerical correctness, requested answer format, and clarification. The focused pass correctly gave 250 cm for 2.5 m, 2,097,152 bytes for 2 MiB, and 240 seconds for four minutes in digits only. It also asked for the starting scale when asked to convert 90 to Fahrenheit. It still missed the ambiguous gallon question, added words to the informal name-only question, and failed six of the eight new questions. These checks guided checkpoint selection and give limited evidence about general accuracy.

Run the checks with `python ml/verify_mini.py ml/checkpoints/mini-0.5-prompt-batch-01 ml/checkpoints/mini-0.5-prompt-batch-02`.
