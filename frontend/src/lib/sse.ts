import { chatEvents, type ChatEvent } from "./contracts";
import { ApiError, responseError } from "./errors";

const maxEventSize = 512_000;

function interrupted(): ApiError {
  return new ApiError(
    502,
    "STREAM_INTERRUPTED",
    "The reply stopped before it finished. Please try again.",
  );
}

async function* responseLines(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let remainder = "";
  let trailingCR = false;
  let ended = false;
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) {
        ended = true;
        remainder += decoder.decode();
        if (remainder) throw interrupted();
        return;
      }
      let chunk = decoder.decode(result.value, { stream: true });
      if (!chunk) continue;
      if (trailingCR && chunk.startsWith("\n")) chunk = chunk.slice(1);
      trailingCR = chunk.endsWith("\r");
      const lines = (remainder + chunk).split(/\r\n|\r|\n/);
      remainder = lines.pop() ?? "";
      if (remainder.length > maxEventSize) throw interrupted();
      for (const line of lines) {
        if (line.length > maxEventSize) throw interrupted();
        yield line;
      }
    }
  } finally {
    if (!ended) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function* readChatStream(
  response: Response,
): AsyncGenerator<ChatEvent> {
  if (!response.ok) throw await responseError(response);
  if (
    !response.body ||
    !response.headers.get("content-type")?.startsWith("text/event-stream")
  )
    throw interrupted();
  let event = "message";
  let data: string[] = [];
  let size = 0;
  for await (const line of responseLines(response.body)) {
    if (line === "") {
      if (data.length > 0 && Object.hasOwn(chatEvents, event)) {
        const name = event as keyof typeof chatEvents;
        let body: unknown;
        try {
          body = JSON.parse(data.join("\n"));
        } catch {
          throw interrupted();
        }
        const parsed = chatEvents[name].safeParse(body);
        if (!parsed.success) throw interrupted();
        yield { event: name, data: parsed.data } as ChatEvent;
        if (name === "done" || name === "error") return;
      }
      event = "message";
      data = [];
      size = 0;
      continue;
    }
    if (line.startsWith(":")) continue;
    const split = line.indexOf(":");
    const field = split < 0 ? line : line.slice(0, split);
    const value = split < 0 ? "" : line.slice(split + 1).replace(/^ /, "");
    if (field === "event") event = value || "message";
    if (field === "data") {
      size += value.length + 1;
      if (size > maxEventSize) throw interrupted();
      data.push(value);
    }
  }
  throw interrupted();
}
