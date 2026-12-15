import http.client
from http.server import HTTPServer
import json
from threading import Thread
import unittest
from unittest.mock import Mock

import torch

from serve import MODEL_ID, handler_for


class MiniServingTests(unittest.TestCase):
    def setUp(self):
        self.tokenizer = Mock(eos_token_id=0)
        self.tokenizer.apply_chat_template.return_value = {"input_ids": torch.tensor([[1, 2]])}
        self.tokenizer.encode.return_value = [3]
        self.tokenizer.decode.return_value = "Generated answer."
        self.model = Mock()
        self.model.generate.return_value = torch.tensor([[1, 2, 3]])
        server = HTTPServer(("127.0.0.1", 0), handler_for(self.tokenizer, self.model))
        thread = Thread(target=server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(thread.join)
        self.addCleanup(server.shutdown)
        self.connection = http.client.HTTPConnection(*server.server_address, timeout=5)
        self.addCleanup(self.connection.close)

    def send(self, prompt, **options):
        body = {"model": MODEL_ID, "messages": [{"role": "user", "content": prompt}], **options}
        self.connection.request("POST", "/v1/chat/completions", json.dumps(body), {"Content-Type": "application/json"})
        response = self.connection.getresponse()
        return response.status, response.headers, response.read().decode()

    def test_calculation_in_json_and_streaming_replies(self):
        status, _, body = self.send("12.5% of 80")
        self.assertEqual(status, 200)
        response = json.loads(body)
        self.assertEqual(response["choices"][0]["message"]["content"], "10")
        self.assertEqual(response["zenith_calculation"], {"tokens": 1})
        status, headers, body = self.send("Convert 80 to Fahrenheit.", stream=True)
        self.assertEqual(status, 200)
        self.assertEqual(headers["Content-Type"], "text/event-stream")
        chunk, done = body.strip().split("\n\n")
        frame = json.loads(chunk.removeprefix("data: "))
        self.assertEqual(frame["choices"][0]["delta"]["content"],
                         "What temperature scale is the starting value in?")
        self.assertNotIn("zenith_calculation", frame)
        self.assertEqual(done, "data: [DONE]")
        self.model.generate.assert_not_called()

    def test_unrecognized_requests_still_use_the_model(self):
        status, _, body = self.send("Explain a rainbow in one sentence.")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["choices"][0]["message"]["content"], "Generated answer.")
        self.assertNotIn("zenith_calculation", json.loads(body))
        self.model.generate.assert_called_once()

    def test_request_validation_runs_before_calculator(self):
        status, _, _ = self.send("1 + 1", model="unknown")
        self.assertEqual(status, 400)
        status, _, _ = self.send("1 + 1", max_tokens=0)
        self.assertEqual(status, 400)
        self.model.generate.assert_not_called()


if __name__ == "__main__":
    unittest.main()
