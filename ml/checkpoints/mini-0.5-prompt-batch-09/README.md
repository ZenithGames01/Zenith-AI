# Zenith Mini 0.5 prompt batch 09

This adapter starts from [Batch 08](../mini-0.5-prompt-batch-08) and uses the same Qwen2.5-0.5B-Instruct base weights under the [Apache 2.0 license](../mini-0.5-beta/LICENSE). The CPU session used [300 new questions and answers](../../mini-prompt-batch-09.jsonl) plus 14 foundation examples and completed 314 steps in 4.9 minutes. The selected step 240 adapter had seen 226 of the new questions and all 14 foundation examples.

Steps 80, 160, and 240 each passed 42 of the 96 earlier checks. The final step passed 37. Step 240 was selected as the latest checkpoint tied for the highest score. The [24 fresh evaluation questions](../../mini-prompt-batch-09-checks.json) stayed out of training and checkpoint selection. Both checkpoints used greedy CPU generation with bfloat16 and no calculator or name handler.

| Unaided check group | Batch 08 | Batch 09 step 240 |
| --- | ---: | ---: |
| Earlier checks used for selection | 39/96 | 42/96 |
| Fresh conversions | 0/12 | 1/12 |
| Fresh clarification and name | 5/8 | 6/8 |
| Fresh everyday math | 1/4 | 0/4 |
| Fresh total | 6/24 | 7/24 |

On the earlier checks, Batch 09 picked up a length conversion, a duration conversion, and two missing temperature scale questions. It lost a digits-only check by adding a unit to a correct temperature result. On the fresh checks it picked up one length conversion and one missing temperature scale question, and lost the question asking for one quarter of 84. Exact conversions and everyday arithmetic remain unreliable. These checklists measure targeted fixes in math, clarification, and formatting. The new school, coding, and summary examples did not receive a separate model evaluation in this batch.
