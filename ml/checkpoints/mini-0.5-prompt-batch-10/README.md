# Zenith Mini 0.5 prompt batch 10

This adapter starts from [Batch 09](../mini-0.5-prompt-batch-09) and uses the same Qwen2.5-0.5B-Instruct base under the [Apache 2.0 license](../mini-0.5-beta/LICENSE). The CPU session trained on [750 new examples](../../mini-prompt-batch-10.jsonl) and 14 foundation examples, completing all 764 steps in 12.5 minutes.

Checkpoint selection used 120 earlier questions and [16 additional math questions](../../mini-prompt-batch-10-development.json). The plain checkpoints improved on the development math questions but slipped on the earlier checks. The two blends that preserved or improved both baseline scores each scored 54 of 136. The 20% blend was selected because it passed more earlier checks. It moves the Batch 09 adapter weights 20% toward the step 360 weights, which had seen 346 of the 750 new examples and all 14 foundation examples.

| Candidate | Earlier checks | Development math |
| --- | ---: | ---: |
| Batch 09 | 49/120 | 3/16 |
| Batch 10 step 180 | 47/120 | 6/16 |
| Batch 10 step 360 | 47/120 | 6/16 |
| Batch 10 step 540 | 44/120 | 6/16 |
| Batch 10 step 720 | 46/120 | 6/16 |
| Batch 10 step 764 | 45/120 | 6/16 |
| 65% blend toward step 360 | 47/120 | 6/16 |
| 35% blend toward step 360 | 49/120 | 5/16 |
| **Selected 20% blend toward step 360** | **50/120** | **4/16** |

The [48 fresh questions](../../mini-prompt-batch-10-checks.json) stayed out of training and checkpoint selection. All scores use unaided greedy CPU generation with bfloat16. During review, two summary scoring patterns were expanded to recognize accurate paraphrases from both checkpoints. This added two passes to each score and preserved the difference between them.

| Fresh check group | Batch 09 | Batch 10 selected |
| --- | ---: | ---: |
| Everyday math | 3/16 | 3/16 |
| Conversions | 1/12 | 1/12 |
| Clarification and name | 4/8 | 4/8 |
| School subjects | 2/4 | 2/4 |
| Python traces | 1/4 | 1/4 |
| Summaries | 2/4 | 3/4 |
| **Total** | **13/48** | **14/48** |

The selected adapter recovered two earlier arithmetic answers and lost one earlier missing-temperature-scale check. On the fresh questions, it kept the book count in a library summary that Batch 09 omitted. Fresh arithmetic and unit conversions remain unreliable.

```sh
python ml/blend_mini_adapters.py ml/checkpoints/mini-0.5-prompt-batch-09 \
  data/mini-prompt-batch-10/step-360 data/mini-prompt-batch-10-blend-20 --fraction 0.20
python ml/verify_mini.py ml/checkpoints/mini-0.5-prompt-batch-09 \
  ml/checkpoints/mini-0.5-prompt-batch-10 --checks ml/mini-prompt-batch-10-checks.json --bf16
```
