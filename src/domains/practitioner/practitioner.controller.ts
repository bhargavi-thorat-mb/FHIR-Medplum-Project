import { HTTP_STATUS } from "../../constants/http";
import { asyncHandler } from "../../middleware/asyncHandler";
import { sendSuccess } from "../../utils/response";
import * as practitionerService from "./practitioner.service";
import type { CreatePractitionerInput } from "./practitioner.types";

/**
 * POST /practitioners - builds a FHIR Practitioner and creates it.
 * Body validation runs in validateBody middleware on the route.
 */
export const createPractitioner = asyncHandler(async (req, res) => {
  const practitioner = await practitionerService.createPractitioner(
    req.body as CreatePractitionerInput
  );

  return sendSuccess(
    res,
    HTTP_STATUS.CREATED,
    "Practitioner created successfully",
    practitioner
  );
}, "Failed to create practitioner");

/**
 * GET /practitioners - searches Practitioners with optional name/identifier
 * filters and _count/_offset pagination. Query validation runs in
 * validateQuery middleware on the route.
 *
 * Same envelope as GET /patients: `data` holds a plain Practitioner array,
 * with `total` (all matches) and `count` (this page) alongside it.
 * Responds 200 with an empty array when nothing matches - never 404.
 */
export const getAllPractitioners = asyncHandler(async (req, res) => {
  const practitioners = await practitionerService.getAllPractitioners(req.query);

  return sendSuccess(
    res,
    HTTP_STATUS.OK,
    "Practitioners retrieved successfully",
    practitioners,
    {
      total: practitioners.bundle.total ?? practitioners.length, // all matches
      count: practitioners.length, // this page
    }
  );
}, "Failed to retrieve practitioners");

/**
 * GET /practitioners/:id - reads a single Practitioner by its Medplum id.
 * The blank-id guard lives in requireIdParam middleware on the route.
 */
export const getPractitioner = asyncHandler<{ id: string }>(
  async (req, res) => {
    const practitioner = await practitionerService.getPractitionerById(
      req.params.id
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Practitioner retrieved successfully",
      practitioner
    );
  },
  "Failed to retrieve practitioner"
);
