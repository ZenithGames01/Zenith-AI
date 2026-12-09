import { once } from "node:events";
import type { Response } from "express";

type StreamEvent = "start" | "token" | "done" | "error";

export function createEventStream(res: Response) {
  let heartbeat: NodeJS.Timeout | undefined;

  function open() {
    if (res.headersSent) return;
    res.status(200).set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    heartbeat = setInterval(() => {
      if (!res.destroyed && !res.writableEnded && !res.writableNeedDrain) res.write(": keep-alive\n\n");
    }, 15_000).unref();
  }

  return {
    async send(event: StreamEvent, payload: unknown, signal: AbortSignal) {
      signal.throwIfAborted();
      open();
      if (!res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`)) {
        await once(res, "drain", { signal });
      }
    },
    close() {
      clearInterval(heartbeat);
      if (res.headersSent && !res.destroyed && !res.writableEnded) res.end();
    },
  };
}
