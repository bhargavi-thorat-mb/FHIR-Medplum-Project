import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { HTTP_STATUS } from "../constants/http";
import { MESSAGES, VALIDATION_ERRORS } from "../constants/messages";
import { sendError } from "../utils/response";

/**
 * Brute-force brake on failed x-api-key attempts.
 *
 * skipSuccessfulRequests is true so a request that ends 2xx/3xx is refunded to
 * the caller's budget - a valid key is never throttled by this limiter.
 * requestWasSuccessful narrows that further: without it, an authenticated
 * caller's ordinary 400s and 404s would also burn the budget and could lock
 * out a working integration over nothing more than a few bad ids. Only
 * apiKeyAuth's 401 accumulates.
 *
 * Registered ahead of apiKeyAuth on purpose. The refund is applied from a
 * res.on("finish") hook, so this must already be on the stack when apiKeyAuth
 * writes its status - a limiter mounted after apiKeyAuth would never run at
 * all on a rejected key, since apiKeyAuth responds instead of calling next().
 *
 * Uses the default MemoryStore: per-process counters, correct for a single
 * instance only. Multi-instance deployments need a shared store
 * (rate-limit-redis) so attempts are counted across replicas - not done here.
 *
 * Responds 429 through sendError so the body matches this API's envelope
 * rather than the package's own default error shape.
 */
export const authRateLimit: RequestHandler = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) =>
    res.statusCode !== HTTP_STATUS.UNAUTHORIZED,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, res) => {
    sendError(
      res,
      HTTP_STATUS.TOO_MANY_REQUESTS,
      MESSAGES.RATE_LIMIT_EXCEEDED,
      [VALIDATION_ERRORS.RATE_LIMIT_EXCEEDED]
    );
  },
});
