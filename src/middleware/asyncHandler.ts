import type { NextFunction, Request, RequestHandler, Response } from "express";

/**
 * Carries the per-handler failure message alongside the original error.
 *
 * Each endpoint has its own message ("Failed to create patient" vs
 * "Failed to retrieve patients"), so the global error handler needs that
 * context to reproduce the exact same response body it did before.
 */
export class HandlerError extends Error {
  readonly failureMessage: string;
  readonly original: unknown;

  constructor(failureMessage: string, original: unknown) {
    super(failureMessage);
    this.name = "HandlerError";
    this.failureMessage = failureMessage;
    this.original = original;
  }
}

/** An async Express handler, optionally typed with route params. */
type AsyncRequestHandler<P> = (
  req: Request<P>,
  res: Response,
  next: NextFunction
) => Promise<unknown>;

/**
 * Wraps an async handler so rejections are forwarded to the error middleware
 * instead of needing an inline try/catch in every controller.
 * @param fn - The async route handler.
 * @param failureMessage - Message used if the handler throws, e.g. "Failed to create patient".
 * @returns An Express handler that never leaves a promise unhandled.
 */
export const asyncHandler = <P = Record<string, string>>(
  fn: AsyncRequestHandler<P>,
  failureMessage: string
): RequestHandler => {
  return (req, res, next) => {
    Promise.resolve(fn(req as Request<P>, res, next)).catch((error: unknown) => {
      next(new HandlerError(failureMessage, error));
    });
  };
};
