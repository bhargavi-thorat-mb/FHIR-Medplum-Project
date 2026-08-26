import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { env } from "../config/env";
import { HTTP_STATUS } from "../constants/http";
import { MESSAGES, VALIDATION_ERRORS } from "../constants/messages";
import { sendError } from "../utils/response";

/** Length-safe constant-time comparison of two secrets. */
const secretsMatch = (provided: string, expected: string): boolean => {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  // timingSafeEqual throws on length mismatch, so check that first
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * PLACEHOLDER authentication for this API's own callers.
 *
 * This is separate from Medplum's client-credentials auth: it guards who may
 * call this service, while medplum.service.ts handles how this service talks
 * to Medplum. It is a single shared secret with no notion of users, roles, or
 * expiry - adequate for the POC stage only. See the README/summary for what a
 * production implementation needs.
 *
 * Responds 401 when the x-api-key header is absent or does not match.
 */
export const apiKeyAuth: RequestHandler = (req, res, next) => {
  const provided = req.header("x-api-key");

  if (!provided || !secretsMatch(provided, env.API_KEY)) {
    sendError(res, HTTP_STATUS.UNAUTHORIZED, MESSAGES.UNAUTHORIZED, [
      VALIDATION_ERRORS.API_KEY_REQUIRED,
    ]);
    return;
  }

  next();
};
