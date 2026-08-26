import type { RequestHandler } from "express";
import { HTTP_STATUS } from "../constants/http";
import { MESSAGES } from "../constants/messages";
import { sendError } from "../utils/response";
import type { Validator } from "./validateBody";

/**
 * Builds middleware that validates req.query before the controller runs.
 * Replaces the manual validation block that opened each search handler.
 * @param validate - The domain validator to apply.
 * @returns Middleware sending 400 on failure, otherwise calling next().
 */
export const validateQuery = (validate: Validator): RequestHandler => {
  return (req, res, next) => {
    const errors = validate(req.query);

    if (errors.length > 0) {
      sendError(
        res,
        HTTP_STATUS.BAD_REQUEST,
        MESSAGES.VALIDATION_FAILED,
        errors
      );
      return;
    }

    next();
  };
};
