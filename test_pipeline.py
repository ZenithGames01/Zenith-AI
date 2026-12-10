"""Check that the CPU ML environment can execute a small forward pass."""

import torch


def test_cpu_forward_pass() -> None:
    device = torch.device("cpu")
    model = torch.nn.Linear(4, 2, device=device).eval()
    batch = torch.ones((3, 4), device=device)

    with torch.inference_mode():
        scores = model(batch)

    assert scores.shape == (3, 2)
    assert scores.device == device
    assert torch.isfinite(scores).all().item()


if __name__ == "__main__":
    test_cpu_forward_pass()
    print("CPU forward pass passed (3 × 4 input, 3 × 2 output).")
