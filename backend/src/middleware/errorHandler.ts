import { STATUS_CODES } from "node:http";
import type { ErrorRequestHandler, RequestHandler } from "express";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new HttpError(404, "NOT_FOUND", "We couldn't find that page."));
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof HttpError) {
    res.status(error.status).json({ error: {
      code: error.code,
      message: error.message,
      ...(error.details === undefined ? {} : { details: error.details }),
    } });
    return;
  }

  const status = error instanceof Object && "status" in error ? error.status : undefined;
  if (status === 413) {
    res.status(status).json({ error: { code: "PAYLOAD_TOO_LARGE", message: "This request is too large." } });
    return;
  }
  if (typeof status === "number" && status >= 400 && status < 500 && STATUS_CODES[status]) {
    res.status(status).json({ error: { code: "INVALID_REQUEST", message: "Please check the request format." } });
    return;
  }

  // Parser errors can carry submitted content, including passwords. Log only the error type.
  console.error("Backend request failed", error instanceof Error ? error.name : "Unknown error");
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } });
};
