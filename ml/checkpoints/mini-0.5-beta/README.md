# Mini 0.5 Beta adapter

This is an experimental LoRA adapter for [Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct/tree/7ae557604adf67be50417f59c2c2f167def9a775), distributed with its Apache 2.0 license. It requires the original base weights to run.

Zenith AI trained this adapter on a CPU for two epochs over 14 authored examples of clear explanations, friendly coding help, and how to respond when information is missing. See [the examples](../../examples.json). This small experiment cannot establish general accuracy or guarantee clean language.

Across five held-out questions, mean assistant-token loss was 2.279 for the base model and 1.579 with the adapter. A local Zenith Chat integration test streamed and saved the reply “Two plus two equals four.”

From the repository root, run `python ml/serve.py --adapter ml/checkpoints/mini-0.5-beta` with the Python dependencies installed.
