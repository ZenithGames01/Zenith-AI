# Zenith Mini 0.5 prompt batch 01

This experimental LoRA adapter starts from the [Mini curriculum checkpoint](../mini-0.5-beta-curriculum). It uses the original Qwen2.5-0.5B-Instruct base weights under the [Apache 2.0 license](../mini-0.5-beta/LICENSE). The training session completed 50 new JSONL examples and 14 foundation examples on CPU in 2.2 minutes.

[Batch 01](../../mini-prompt-batch-01.jsonl) follows the supplied example format and approximates its requested mix. The examples cover direct answers, clarification, informal wording, uncertainty, conversions, runnable code, and concise reasoning or safe redirection. [The held-out questions](../../mini-prompt-batch-01-eval.json) were reserved for evaluation.

With the same Zenith Mini 0.5 system prompt for both checkpoints, the mean assistant-token loss on the 11 held-out questions fell from 1.350 to 1.226. This score measures agreement with the reference text.

Generated answers still had substantial errors. The adapter said 2.5 meters is 125.4 centimeters, gave the byte count for 1 MiB when asked for 2 MiB, and assumed a temperature scale when the starting scale was missing. It gave a U.S. gallon volume in cubic inches when asked for liters without a gallon system. It recognized the Zenith Mini 0.5 name in informal wording but added a follow-up after a request for just the name. It also answered 24 seconds for four minutes. Use this checkpoint for evaluation and further training.
