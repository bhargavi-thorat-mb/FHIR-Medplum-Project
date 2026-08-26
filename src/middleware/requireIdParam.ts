import type { RequestHandler } from "express";
import { HTTP_STATUS } from "../constants/http";
import { MESSAGES, VALIDATION_ERRORS } from "../constants/messages";
import { sendError } from "../utils/response";

/**
 * Rejects a request whose :id path param is missing or blank.
 *
 * Express only routes to "/:id" when a segment is present, so this catches
 * whitespace-only ids such as GET /patients/%20. Replaces the identical
 * inline guard that was duplicated across all five get-by-id handlers.
 */
export const requireIdParam: RequestHandler<{ id: string }> = (
  req,
  res,
  next
) => {
  const { id } = req.params;

  if (!id || id.trim().length === 0) {
    sendError(res, HTTP_STATUS.BAD_REQUEST, MESSAGES.VALIDATION_FAILED, [
      VALIDATION_ERRORS.ID_REQUIRED,
    ]);
    return;
  }

  next();
};
