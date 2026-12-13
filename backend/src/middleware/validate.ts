import { z } from "zod";
import { HttpError } from "./errorHandler.js";

export function parseBody<Schema extends z.ZodType>(schema: Schema, body: unknown): z.output<Schema> {
  const result = schema.safeParse(body);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.map(String).join("."),
      message: issue.message,
    }));
    throw new HttpError(400, "VALIDATION_ERROR", "Please check the highlighted fields.", details);
  }
  return result.data;
}
