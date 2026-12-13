# Zenith Mini 0.5 prompt batch 07

The selected adapter starts from [Batch 02](../mini-0.5-prompt-batch-02) and uses the same Qwen2.5-0.5B-Instruct base weights. See the [Apache 2.0 license](../mini-0.5-beta/LICENSE).

The first CPU session used [50 new examples](../../mini-prompt-batch-07.jsonl), [56 drills](../../mini-prompt-batch-07-drills.jsonl), and the 14 foundation examples. It passed 15 of 56 validation checks. Three interpolations with Batch 02 each passed 17. A preference run over 36 drill pairs passed 12.

The selected experiment restarted from Batch 02 and trained for 102 steps over [88 focused drills](../../mini-prompt-batch-07-focused.jsonl) and the 14 foundation examples. This run took 2.6 CPU minutes. An earlier attempt was stopped after a drill was found to duplicate a fresh check. The selected run used a replacement drill and restarted from the original Batch 02 weights. Its training prompts and evaluation prompts have no exact overlap.

| Unaided check group | Batch 02 | Batch 07 focused |
| --- | ---: | ---: |
| Earlier validation checks | 18/56 | 20/56 |
| Batch 07 fresh calculations | 1/8 | 1/8 |
| Batch 07 fresh clarification and name | 3/8 | 5/8 |
| Total | 22/72 | 26/72 |

The selected checkpoint gained six passes and lost four on the earlier validation questions. It learned to ask for the missing unit on the 19-to-liters, 17.5-to-seconds, and 2.75-to-bytes prompts. It also asked an unnecessary clarification on the 2 MiB byte conversion, which Batch 02 got right. Fresh calculation accuracy stayed at one of eight. The [16 fresh prompts](../../mini-prompt-batch-07-checks.json) were reserved for the final model comparison.

The optional local calculator and exact-name handler answer all 72 tested prompts. Those answers are counted separately from the unaided model scores.
