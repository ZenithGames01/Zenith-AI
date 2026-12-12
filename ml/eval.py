"""Compare base and fine-tuned Mini responses on held-out examples."""
import argparse
from contextlib import nullcontext

import torch
from peft import PeftModel

from model import BASE_MODEL, batch, load, prompt_tokens, read_examples


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("adapter")
    parser.add_argument("--base", default=BASE_MODEL)
    parser.add_argument("--generate", action="store_true", help="Print paired sample replies")
    args = parser.parse_args()

    torch.set_num_threads(min(3, torch.get_num_threads()))
    tokenizer, base = load(args.base)
    model = PeftModel.from_pretrained(base, args.adapter).eval()
    examples = read_examples("eval")

    for label, context in [("Base", model.disable_adapter()), ("Mini adapter", nullcontext())]:
        with context, torch.inference_mode():
            losses = [
                model(**batch(tokenizer, question, answer), use_cache=False).loss.item()
                for question, answer in examples
            ]
            print(f"{label}: held-out assistant loss {sum(losses) / len(losses):.3f}", flush=True)
            if args.generate:
                for question, _ in examples[:2]:
                    ids = torch.tensor([prompt_tokens(tokenizer, question)])
                    output = model.generate(
                        input_ids=ids, attention_mask=torch.ones_like(ids), max_new_tokens=96,
                        do_sample=False, pad_token_id=tokenizer.eos_token_id,
                    )
                    reply = tokenizer.decode(output[0, ids.shape[1]:], skip_special_tokens=True)
                    print(f"{question}\n{reply}", flush=True)


if __name__ == "__main__":
    main()
