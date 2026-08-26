import type { Response } from "express";

/**
 * Sends a success envelope: { success, message, ...extra, data }.
 *
 * `extra` keys are placed before `data` so list endpoints keep their existing
 * { success, message, total, count, data } key order.
 * @param res - The Express response.
 * @param status - HTTP status code, e.g. 200 or 201.
 * @param message - Human-readable success message.
 * @param data - The payload placed under `data`.
 * @param extra - Optional top-level fields such as total/count/binaryId.
 */
export const sendSuccess = <T>(
  res: Response,
  status: number,
  message: string,
  data: T,
  extra?: Record<string, unknown>
): Response => {
  return res.status(status).json({
    success: true,
    message,
    ...extra,
    data,
  });
};

/**
 * Sends an error envelope.
 *
 * The two error shapes are intentionally distinct and must not be unified:
 * - an array becomes `errors` - a validation failure the caller can fix
 * - a string becomes `error`  - a downstream/Medplum failure
 * @param res - The Express response.
 * @param status - HTTP status code.
 * @param message - Human-readable failure message.
 * @param errors - string[] for validation failures, string for exceptions.
 */
export const sendError = (
  res: Response,
  status: number,
  message: string,
  errors: string[] | string
): Response => {
  const payload = Array.isArray(errors)
    ? { success: false, message, errors }
    : { success: false, message, error: errors };

  return res.status(status).json(payload);
};
