# Zenith Mini 0.5 prompt batch 13

This LoRA adapter continues Batch 11 on Qwen2.5-0.5B-Instruct under the Apache 2.0 license. The CPU run used all 1,000 new correction questions and 14 foundation examples. It resumed from step 606 and completed all 1,014 steps in two sessions totaling 17.1 minutes. [Training questions](../../mini-prompt-batch-13.jsonl) · [Starting checkpoint](../mini-0.5-prompt-batch-11) · [License](../mini-0.5-beta/LICENSE)

Five snapshots were screened on 48 questions from Batch 12 and 16 development questions. Steps 200, 400, and 600 tied for the highest screening score. Step 600 led the comparison on the full earlier set after seeing 586 new questions and all 14 foundation examples. [Development questions](../../mini-prompt-batch-13-development.json)

| Candidate without calculator | Earlier questions | Batch 13 development |
| --- | ---: | ---: |
| Batch 11 | 114/316 | 5/16 |
| Batch 13 step 200 | 122/316 | 7/16 |
| Batch 13 step 400 | 122/316 | 7/16 |
| **Batch 13 step 600** | **126/316** | **7/16** |

The 48 fresh questions stayed separate from training and checkpoint selection. Scores use greedy CPU generation with bfloat16. The calculator supplied 25 of the assisted replies. The same scoring rules were applied to both models. Review removed credit for clarifications that assumed the source temperature scale and accepted an accurate paraphrase of the missing reason in a cancellation notice. [Fresh questions](../../mini-prompt-batch-13-checks.json)

| Fresh check group | Batch 11 unaided | Batch 13 unaided | Batch 13 with calculator |
| --- | ---: | ---: | ---: |
| Arithmetic | 2/12 | 3/12 | 12/12 |
| Conversions | 1/8 | 1/8 | 8/8 |
| Missing details and identity | 5/8 | 6/8 | 7/8 |
| Python traces | 0/8 | 1/8 | 1/8 |
| Answers grounded in supplied text | 2/8 | 5/8 | 5/8 |
| School corrections | 2/4 | 1/4 | 1/4 |
| **Total** | **12/48** | **17/48** | **34/48** |

Batch 13 preserved more facts in summaries, including the reservation count and pending approval. Unaided unit conversions remain a weakness, and the checkpoint lost one school correction on the fresh set.
