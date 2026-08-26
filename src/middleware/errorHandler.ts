import type { ErrorRequestHandler } from "express";
import { HTTP_STATUS } from "../constants/http";
import { MESSAGES } from "../constants/messages";
import { toHttpError } from "../services/medplum.service";
import { sendError } from "../utils/response";

/**
 * Global error middleware. Must be registered last in app.ts, after all routes.
 *
 * Handles errors raised by wrapped route handlers, reproducing the exact
 * { success, message, error } envelope the inline try/catch blocks produced,
 * plus body-parser failures (malformed JSON, oversized payloads).
 *
 * Anything else (unknown routes, middleware faults) is passed on to Express's
 * default handler.
 */
export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  // A response is already streaming - Express must finish it
  if (res.headersSent) {
    return next(error);
  }

  // Malformed JSON / oversized body. Express's default handler renders these
  // as HTML including a stack trace with absolute file paths, so they are
  // answered here instead. Only `message` is used - never `stack`.
  if (isBodyParserError(error)) {
    const status =
      error.status ?? error.statusCode ?? HTTP_STATUS.BAD_REQUEST;
    const message =
      error.type === "entity.too.large"
        ? MESSAGES.REQUEST_BODY_TOO_LARGE
        : MESSAGES.INVALID_REQUEST_BODY;

    console.error(`${message}:`, error.message);
    return sendError(res, status, message, [error.message]);
  }

  // Not one of ours - let Express handle it
  if (!isHandlerError(error)) {
    return next(error);
  }

  console.error(`${error.failureMessage}:`, error.original);

  const { status, message } = toHttpError(error.original);
  return sendError(res, status, error.failureMessage, message);
};

/** A body-parser failure, as thrown by express.json(). */
interface BodyParserError {
  type: string;
  message: string;
  status?: number;
  statusCode?: number;
}

/**
 * Structural check for a body-parser failure.
 * body-parser tags every one with an `entity.*` type, e.g.
 * "entity.parse.failed" (malformed JSON) or "entity.too.large".
 */
const isBodyParserError = (error: unknown): error is BodyParserError => {
  return (
    typeof error === "object" &&
    error !== null &&
    typeof (error as { type?: unknown }).type === "string" &&
    (error as { type: string }).type.startsWith("entity.") &&
    typeof (error as { message?: unknown }).message === "string"
  );
};

/**
 * Structural check for a HandlerError.
 * Avoids `instanceof` so the guard survives ts-node-dev module reloads,
 * where two copies of the class can otherwise exist.
 */
const isHandlerError = (
  error: unknown
): error is { failureMessage: string; original: unknown } => {
  return (
    typeof error === "object" &&
    error !== null &&
    typeof (error as { failureMessage?: unknown }).failureMessage === "string" &&
    "original" in error
  );
};
