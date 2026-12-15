# Zenith Mini 0.5 prompt batch 12

This experimental LoRA adapter starts from [Batch 11](../mini-0.5-prompt-batch-11) on Qwen2.5-0.5B-Instruct under the [Apache 2.0 license](../mini-0.5-beta/LICENSE). The complete CPU run used [1,000 new correction questions](../../mini-prompt-batch-12.jsonl) and 14 foundation examples. It resumed from saved optimizer state at steps 200 and 668 and completed all 1,014 steps.

The step 600 adapter had seen 586 new questions and all 14 foundation examples. It tied the midpoint of a clarification replay on the selection checks and was chosen for the held-out comparison. The replay used [88 conversion and clarification examples](../../mini-prompt-batch-07-focused.jsonl), [24 name and temperature examples](../../mini-prompt-batch-08-name-repair.jsonl), and 14 foundation examples. The comparisons also tested two weight blends between Batch 11 and step 600.

| Candidate without calculator | Earlier questions | Batch 12 development |
| --- | ---: | ---: |
| Batch 11 | 96/252 | 4/16 |
| Batch 12 step 450 | 93/252 | 5/16 |
| **Batch 12 step 600** | **94/252** | **5/16** |
| Batch 12 full run | 93/252 | 5/16 |
| 35% blend toward step 600 | 94/252 | 4/16 |
| 60% blend toward step 600 | 92/252 | 4/16 |
| Clarification replay midpoint | 94/252 | 5/16 |
| Clarification replay full run | 92/252 | 5/16 |

The [48 fresh questions](../../mini-prompt-batch-12-checks.json) stayed separate from training and checkpoint selection. These results use greedy CPU generation with bfloat16. The calculator handled 33 fresh questions, and Mini generated the other replies. During review, the summary check was tightened for both checkpoints to reject replies that claimed a proposal was approved while approval was pending.

| Fresh check group | Batch 11 unaided | Batch 12 unaided | Batch 11 with calculator | Batch 12 with calculator |
| --- | ---: | ---: | ---: | ---: |
| Arithmetic | 3/16 | 2/16 | 16/16 | 16/16 |
| Conversions | 1/12 | 1/12 | 12/12 | 12/12 |
| Missing details and identity | 6/8 | 6/8 | 8/8 | 8/8 |
| Python traces | 1/4 | 1/4 | 1/4 | 1/4 |
| School subjects | 2/4 | 2/4 | 2/4 | 2/4 |
| Summaries | 1/4 | 2/4 | 1/4 | 2/4 |
| **Total** | **14/48** | **14/48** | **40/48** | **41/48** |

Batch 12 improved on the development checks, where it learned to request a missing time unit in one case. On fresh questions it gained a summary and lost an arithmetic answer. Batch 11 is the recommended checkpoint based on its higher earlier score and the fresh unaided tie. The experimental adapter is available for comparing training changes.
