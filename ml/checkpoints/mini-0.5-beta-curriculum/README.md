# Mini 0.5 Beta curriculum checkpoint

This experimental adapter builds on the [original Mini adapter](../mini-0.5-beta) and the same Qwen2.5-0.5B-Instruct base weights. The base weights are required to run it. See the [Apache 2.0 license](../mini-0.5-beta/LICENSE).

Three CPU training sessions ran under a 15-minute budget per session. The first completed 95 examples in 3.9 minutes, the second completed 130 in 4.8 minutes, and the third completed 155 in 7.7 minutes. The later sessions replayed earlier examples.

- [Broad curriculum](../../mini-curriculum.json) covers school subjects, beginner coding, quick answers, and summaries from supplied event notes.
- [Follow-up practice](../../mini-followup.json) covers worked math, event details, and answer format.
- [Answer completion](../../mini-completion.json) covers complete responses, fill-ins, and clarification when details matter.

The third checkpoint had a mean assistant-token loss of 0.878 on 51 held-out questions. On the nine completion and clarification questions, loss fell from 1.093 for the second checkpoint to about 0.94 for the third. Loss measures closeness to the reference text.

The checkpoint solved and checked a held-out equation and completed the function that returns the larger of two values. It also said a meter has 10 centimeters, reported the wrong perimeter for a rectangle, guessed a conversion unit when the prompt did not supply one, and dropped the rescheduled day and time from a concert summary. These examples show why lower loss does not establish factual accuracy or reliable confidence.

From the repository root, run `python ml/serve.py --adapter ml/checkpoints/mini-0.5-beta-curriculum` with the Python requirements installed.
