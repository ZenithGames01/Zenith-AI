# Zenith Mini 0.5 prompt batch 06

This experimental LoRA adapter starts from [Batch 02](../mini-0.5-prompt-batch-02) and uses the same Qwen2.5-0.5B-Instruct base weights. See the [Apache 2.0 license](../mini-0.5-beta/LICENSE). The 2.2-minute CPU session completed 92 steps over [50 new examples](../../mini-prompt-batch-06.jsonl), [28 drills](../../mini-prompt-batch-06-drills.jsonl), and 14 foundation examples.

| Checkpoint | Unaided | With local answers |
| --- | ---: | ---: |
| Batch 02 | 18/56 | 56/56 |
| Batch 06 | 16/56 | 56/56 |

Evaluation used the 44 earlier checks and 12 [new Batch 06 checks](../../mini-prompt-batch-06-checks.json). Both models passed 4/12 on the new questions unaided. Batch 02 retained the better overall unaided score.

The local evaluation path corrected the seven misses from the previous Batch 02 assisted run. The [calculator](../../mini_convert_prompt.py) handled 50 cases, including worded quantities, explicit gallon and pint systems, and clarification when a needed unit was missing. The [exact-name handler](../../mini_identity.py) answered the other six. The [regression tests](../../test_mini_batch_06_answers.py) cover all 56 prompts and check that conflicting or unrelated requests fall through. These results describe the local handlers and this check suite.
