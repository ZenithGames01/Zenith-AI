import { expect, test } from "vitest";
import type { ChatEvent } from "../src/lib/contracts";
import { readChatStream } from "../src/lib/sse";

const conversation = {
  id: "chat",
  title: "Demo",
  pinned: false,
  archived: false,
  createdAt: "now",
  updatedAt: "now",
};
const done = {
  generationId: "generation",
  conversation,
  assistantMessage: null,
  stopped: true,
};
const encoder = new TextEncoder();

function response(chunks: Uint8Array[]) {
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    }),
    { headers: { "Content-Type": "text/event-stream; charset=utf-8" } },
  );
}

async function events(input: Response) {
  const result: ChatEvent[] = [];
  for await (const event of readChatStream(input)) result.push(event);
  return result;
}

test("decodes split UTF-8, CRLF, comments, and multi-line data across chunks", async () => {
  const bytes = encoder.encode(
    ': keep-alive\r\n\r\nevent: token\r\ndata: {"text":\r\ndata: "A café ☕"}\r\n\r\n' +
      `event: done\r\ndata: ${JSON.stringify(done)}\r\n\r\n`,
  );
  expect(
    await events(response(Array.from(bytes, (byte) => Uint8Array.of(byte)))),
  ).toEqual([
    { event: "token", data: { text: "A café ☕" } },
    { event: "done", data: done },
  ]);
});

test("keeps JSON rejection and interrupted stream errors distinct", async () => {
  await expect(
    events(
      Response.json(
        {
          error: {
            code: "INPUT_BLOCKED",
            message: "Please rephrase your message.",
          },
        },
        { status: 422 },
      ),
    ),
  ).rejects.toMatchObject({ status: 422, code: "INPUT_BLOCKED" });
  await expect(
    events(
      response([encoder.encode('event: token\ndata: {"text":"Partial"}\n\n')]),
    ),
  ).rejects.toMatchObject({ code: "STREAM_INTERRUPTED" });
});

test("accepts a terminal provider failure and rejects malformed event payloads", async () => {
  const error = {
    code: "UPSTREAM_TIMEOUT",
    message: "The model took too long to respond.",
  };
  expect(
    await events(
      response([
        encoder.encode(`event: error\ndata: ${JSON.stringify(error)}\n\n`),
      ]),
    ),
  ).toEqual([{ event: "error", data: error }]);
  await expect(
    events(response([encoder.encode('event: token\ndata: {"text":true}\n\n')])),
  ).rejects.toMatchObject({ code: "STREAM_INTERRUPTED" });
});
