/**
 * Message strings shared verbatim across more than one domain.
 *
 * Resource-specific messages ("Patient created successfully",
 * "Failed to retrieve practitioners") deliberately stay in their own
 * controller - centralizing them would only add indirection.
 */
export const MESSAGES = {
  /** Envelope message for every 400 raised by input validation. */
  VALIDATION_FAILED: "Validation failed",
  /** Body-parser rejected the payload as malformed JSON. */
  INVALID_REQUEST_BODY: "Invalid request body",
  /** Body-parser rejected the payload for exceeding the size limit. */
  REQUEST_BODY_TOO_LARGE: "Request body too large",
  /** Envelope message for a rejected or missing API key. */
  UNAUTHORIZED: "Unauthorized",
  /** Envelope message when the auth rate limiter rejects a caller. */
  RATE_LIMIT_EXCEEDED:
    "Too many failed authentication attempts. Please try again later.",
  /** Envelope message when the global flood cap rejects a caller. */
  GLOBAL_RATE_LIMIT_EXCEEDED: "Too many requests. Please try again later.",
  /**
   * Envelope message when a per-route cap rejects a caller. Deliberately names
   * no domain - one string is reused by every createRouteRateLimit instance.
   */
  ROUTE_RATE_LIMIT_EXCEEDED:
    "Too many requests for this resource. Please try again later.",
} as const;

/**
 * Individual error detail strings that appear in the `errors` array
 * and are identical across domains.
 */
export const VALIDATION_ERRORS = {
  ID_REQUIRED: "id path parameter is required",
  API_KEY_REQUIRED: "Missing or invalid x-api-key header",
  RATE_LIMIT_EXCEEDED:
    "Rate limit: 10 failed authentication attempts per 15 minutes per IP",
  GLOBAL_RATE_LIMIT_EXCEEDED: "Rate limit: 100 requests per minute per IP",
  /**
   * No concrete numbers here, unlike the two above: each createRouteRateLimit
   * instance carries its own limit and window, so the caller reads them off
   * the RateLimit-Policy response header instead.
   */
  ROUTE_RATE_LIMIT_EXCEEDED:
    "Rate limit: too many requests to this resource per IP",
} as const;
