# AGENTS.md

## Environment & Hardware Constraints

- The user works from a Samsung Chromebook via Codex Cloud with a CPU-only container.
- Default to `device="cpu"`. Do not require a local NVIDIA GPU. For workloads that need one, provide cloud notebook ready scripts for Colab or Kaggle.
- Keep datasets and model checkpoints lightweight so tests stay fast and fit in memory. Suitable options include DistilBERT, TinyLlama, Qwen-0.5B, and scikit-learn models.

## Preferred Stack & Patterns

- Classical ML: use `scikit-learn` for tabular data, baselines, and preprocessing.
- Deep learning: use PyTorch with modular `train.py`, `model.py`, and `eval.py` files.
- Pretrained models: use Hugging Face `transformers` and `datasets` for NLP, vision, and tokenization.
- LLM pipelines: use LangChain for RAG and prompt chaining.
- Evaluation: structure assertions and benchmarks so they can plug into `openai/evals`.

## Coding & Testing Rules

- Keep `requirements.txt` updated when adding Python packages.
- Before finishing a task, run a quick smoke test with dummy data to verify shapes and forward passes. Use `pytest` or `python test_pipeline.py`.

## Community & Language

- Use welcoming, respectful language. Keep source code, comments, examples, and user-facing copy free of profanity.
- Follow [the contributing guide](CONTRIBUTING.md) in pull requests and discussions.
