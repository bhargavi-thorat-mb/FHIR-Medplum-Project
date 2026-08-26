import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { HTTP_STATUS } from "../constants/http";
import { MESSAGES, VALIDATION_ERRORS } from "../constants/messages";
import { sendError } from "../utils/response";

/**
 * Broad per-IP flood cap across the whole API.
 *
 * Every request counts, whatever its method and whatever status it ends on -
 * deliberately no skipSuccessfulRequests and no requestWasSuccessful. This is
 * a volume backstop, not an auth signal: a client hammering GET /patients with
 * a perfectly valid key is exactly the traffic it exists to cut off.
 *
 * Intentionally separate from authRateLimit, which is narrow (only apiKeyAuth's
 * 401s accumulate) and long-windowed (10 per 15 minutes). The two answer
 * different questions - "is someone guessing the key?" versus "is anyone, even
 * a legitimate caller, sending more than this instance should absorb?" - so
 * they get their own counters, windows, and messages. Distinct message
 * constants matter here: both reject with 429, and a client that cannot tell a
 * brute-force block from a flood block cannot tell whether fixing its
 * credentials or slowing down is the right response.
 *
 * Uses the default MemoryStore: per-process counters, correct for a single
 * instance only. Multi-instance deployments need a shared store
 * (rate-limit-redis) so a caller's requests are counted across replicas -
 * otherwise the effective cap is 100 per instance, not 100 overall. Not done
 * here.
 *
 * Responds 429 through sendError so the body matches this API's envelope
 * rather than the package's own default error shape.
 */
export const globalRateLimit: RequestHandler = rateLimit({
  windowMs: 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, res) => {
    sendError(
      res,
      HTTP_STATUS.TOO_MANY_REQUESTS,
      MESSAGES.GLOBAL_RATE_LIMIT_EXCEEDED,
      [VALIDATION_ERRORS.GLOBAL_RATE_LIMIT_EXCEEDED]
    );
  },
});
