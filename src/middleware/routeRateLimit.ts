import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { HTTP_STATUS } from "../constants/http";
import { MESSAGES, VALIDATION_ERRORS } from "../constants/messages";
import { sendError } from "../utils/response";

/** Tuning for one per-route limiter instance. */
export interface RouteRateLimitConfig {
  /** Requests allowed per window, per IP, across every method on the route. */
  limit: number;
  /** Window length in milliseconds. Defaults to one minute. */
  windowMs?: number;
}

/**
 * Builds a flat per-route request cap, scoped to one domain router.
 *
 * The cap is per route prefix and covers every HTTP method on it - a GET and a
 * POST draw from the same budget, deliberately not split by method. Every
 * request counts whatever status it ends on, so there is no
 * skipSuccessfulRequests and no requestWasSuccessful: this is a volume cap on
 * already-authenticated traffic, not an auth signal like authRateLimit.
 *
 * Mount it on a domain router (app.use("/patients", limiter, patientRoutes)),
 * never globally - globalRateLimit already covers the whole API, and mounting
 * this one at the app level would just duplicate it with different numbers.
 *
 * A factory rather than a fixed limiter because each domain needs its own
 * counter. Every rateLimit() call allocates a fresh MemoryStore of its own
 * unless a store is passed in explicitly, so two calls to this factory can
 * never share state - express-rate-limit even rejects a store instance reused
 * across limiters. The consequence worth knowing: domain budgets are fully
 * independent, so a client one request away from its /patients limit still has
 * an untouched allowance on /encounters, and a client could run limit x
 * (number of domains) requests per window in total. globalRateLimit is what
 * bounds that aggregate.
 *
 * Single-instance only, like the other two limiters: MemoryStore counts per
 * process, so N replicas means N times the effective cap. A shared
 * rate-limit-redis store is the fix - not done here.
 *
 * @param limit - Requests allowed per window, per IP, across all methods.
 * @param windowMs - Window length in ms; defaults to one minute.
 * @returns Middleware that responds 429 through this API's error envelope.
 */
export const createRouteRateLimit = ({
  limit,
  windowMs = 60 * 1000,
}: RouteRateLimitConfig): RequestHandler =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      sendError(
        res,
        HTTP_STATUS.TOO_MANY_REQUESTS,
        MESSAGES.ROUTE_RATE_LIMIT_EXCEEDED,
        [VALIDATION_ERRORS.ROUTE_RATE_LIMIT_EXCEEDED]
      );
    },
  });
