import { malformed } from "./base.js";

const frameLimit = 262_144;
const jsonLimit = 2_097_152;

export function appendPath(baseUrl: string, path: string): URL {
  const url = new URL(baseUrl);
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
  return url;
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw malformed();
  }
}

async function* bodyChunks(response: Response): AsyncGenerator<string> {
  if (!response.body) throw malformed();
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let complete = false;
  const decode = (value?: Uint8Array, stream = false) => {
    try {
      return decoder.decode(value, { stream });
    } catch {
      throw malformed();
    }
  };
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) {
        complete = true;
        const end = decode();
        if (end) yield end;
        return;
      }
      yield decode(result.value, true);
    }
  } finally {
    if (!complete) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function responseJson(response: Response): Promise<unknown> {
  let text = "";
  for await (const chunk of bodyChunks(response)) {
    text += chunk;
    if (text.length > jsonLimit) throw malformed();
  }
  return parseJson(text);
}

async function* responseLines(response: Response): AsyncGenerator<string> {
  let line = "";
  let trailingCR = false;
  for await (let chunk of bodyChunks(response)) {
    if (!chunk) continue;
    if (trailingCR && chunk.startsWith("\n")) chunk = chunk.slice(1);
    trailingCR = chunk.endsWith("\r");
    const lines = chunk.split(/\r\n|\r|\n/);
    for (let index = 0; index < lines.length; index++) {
      line += lines[index] ?? "";
      if (line.length > frameLimit) throw malformed();
      if (index < lines.length - 1) {
        yield line;
        line = "";
      }
    }
  }
  if (line) yield line;
}

export async function* ndjsonFrames(response: Response): AsyncGenerator<unknown> {
  for await (const line of responseLines(response)) {
    if (line.trim()) yield parseJson(line);
  }
}

export async function* sseFrames(response: Response): AsyncGenerator<{ data: string; event: string }> {
  let data: string[] = [];
  let size = 0;
  let event = "message";
  for await (const line of responseLines(response)) {
    if (!line) {
      if (data.length) yield { data: data.join("\n"), event };
      data = [];
      size = 0;
      event = "message";
      continue;
    }
    if (line.startsWith(":")) continue;
    const colon = line.indexOf(":");
    const name = colon < 0 ? line : line.slice(0, colon);
    const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
    if (name === "event") event = value || "message";
    if (name === "data") {
      size += value.length + 1;
      if (size > frameLimit) throw malformed();
      data.push(value);
    }
  }
  // An SSE event ends with a blank line. A partial event may have been cut off in transit.
  if (data.length) throw malformed();
}
