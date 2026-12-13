# Zenith Mini 0.5 prompt batch 08

This adapter starts from [Batch 07](../mini-0.5-prompt-batch-07) and uses the same Qwen2.5-0.5B-Instruct base weights under the [Apache 2.0 license](../mini-0.5-beta/LICENSE).

The first CPU session trained on [50 new examples](../../mini-prompt-batch-08.jsonl), [56 conversion drills](../../mini-prompt-batch-08-drills.jsonl), and 14 foundation examples. It completed 120 steps in 2.9 minutes and tied Batch 07 at 26 of 72. Interpolating 65% toward that run improved the earlier score to 28 but lost a missing-scale answer on the original new questions.

The selected checkpoint then used [36 scale drills](../../mini-prompt-batch-08-scale-repair.jsonl), blended 40% of that repair back into the 65% trial, and trained on [24 name and temperature drills](../../mini-prompt-batch-08-name-repair.jsonl). The two follow-up CPU sessions included the 14 foundation examples and took 1.4 and 1.0 minutes.

| Unaided check group | Batch 07 | Batch 08 selected |
| --- | ---: | ---: |
| Earlier validation checks | 26/72 | 28/72 |
| First Batch 08 checks, used during selection | 6/16 | 6/16 |
| Independent confirmation | 4/8 | 5/8 |
| Total | 36/96 | 39/96 |

The final checkpoint kept all of Batch 07's passes on the 96 checked prompts. It added a correct centimeter conversion, an exact model-name reply, and a request for the missing temperature scale on a new prompt. It still made errors on fully specified calculations, including a fractional-minute conversion and a decimal megabyte conversion.

The [first Batch 08 checks](../../mini-prompt-batch-08-checks.json) exposed the regression and were reused during selection. The [eight confirmation prompts](../../mini-prompt-batch-08-confirmation.json) were separate from training and were not used to select the final weights. The optional local calculator and name handler passed all 96 cases when tested separately.
