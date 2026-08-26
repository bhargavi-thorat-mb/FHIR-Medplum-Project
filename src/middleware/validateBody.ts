import type { RequestHandler } from "express";
import { HTTP_STATUS } from "../constants/http";
import { MESSAGES } from "../constants/messages";
import { sendError } from "../utils/response";

/**
 * A domain validator: takes raw input, returns error messages.
 * An empty array means valid. Matches every validate*Input /
 * validate*SearchQuery function in the domain services.
 */
export type Validator = (input: unknown) => string[];

/**
 * Builds middleware that validates req.body before the controller runs.
 * Replaces the manual `const errors = ...; if (errors.length > 0)` block
 * that opened each create handler.
 * @param validate - The domain validator to apply.
 * @returns Middleware sending 400 on failure, otherwise calling next().
 */
export const validateBody = (validate: Validator): RequestHandler => {
  return (req, res, next) => {
    const errors = validate(req.body);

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
