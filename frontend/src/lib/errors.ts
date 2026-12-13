import { errorBody } from "./contracts";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function responseError(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => undefined);
  const error = errorBody.safeParse(
    body && typeof body === "object" && "error" in body
      ? body.error
      : undefined,
  );
  if (error.success)
    return new ApiError(
      response.status,
      error.data.code,
      error.data.message,
      error.data.details,
    );
  return new ApiError(
    response.status,
    "REQUEST_FAILED",
    "Zenith Chat could not complete the request. Please try again.",
  );
}

export const readError = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : "Zenith Chat could not connect. Please try again.";
