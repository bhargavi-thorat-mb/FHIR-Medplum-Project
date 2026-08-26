import { HTTP_STATUS } from "../../constants/http";
import { asyncHandler } from "../../middleware/asyncHandler";
import { sendSuccess } from "../../utils/response";
import * as encounterService from "./encounter.service";
import type { CreateEncounterInput } from "./encounter.types";

/**
 * POST /encounters - builds a FHIR Encounter with Patient/Practitioner
 * references and creates it. Body validation runs in validateBody middleware
 * on the route. Unresolvable references surface via toHttpError.
 */
export const createEncounter = asyncHandler(async (req, res) => {
  const encounter = await encounterService.createEncounter(
    req.body as CreateEncounterInput
  );

  return sendSuccess(
    res,
    HTTP_STATUS.CREATED,
    "Encounter created successfully",
    encounter
  );
}, "Failed to create encounter");

/**
 * GET /encounters/:id - reads a single Encounter by its Medplum id.
 * The blank-id guard lives in requireIdParam middleware on the route.
 */
export const getEncounter = asyncHandler<{ id: string }>(async (req, res) => {
  const encounter = await encounterService.getEncounterById(req.params.id);

  return sendSuccess(
    res,
    HTTP_STATUS.OK,
    "Encounter retrieved successfully",
    encounter
  );
}, "Failed to retrieve encounter");
