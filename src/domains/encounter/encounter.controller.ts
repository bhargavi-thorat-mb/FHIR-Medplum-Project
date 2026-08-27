import type { Request, Response } from "express";
import { Service } from "typedi";
import { HTTP_STATUS } from "../../constants/http";
import { sendSuccess } from "../../utils/response";
import { EncounterService } from "./encounter.service";
import type { CreateEncounterInput } from "./encounter.types";

/**
 * HTTP layer for /encounters - unwraps the request, delegates, sends the
 * envelope.
 *
 * Every handler is an arrow-function class property rather than a method, and
 * that is load-bearing: routes pass these to Express as bare references
 * (asyncHandler(encounterController.createEncounter, ...)), which detaches
 * them from the instance. A regular method would arrive with `this` undefined
 * and blow up on the first this.encounterService access. Arrow properties are
 * bound to the instance at construction, so they survive being passed around.
 *
 * asyncHandler is deliberately not applied here - it wraps each handler at the
 * route registration point instead, keeping the failure message next to the
 * route it describes.
 */
@Service()
export class EncounterController {
  constructor(private readonly encounterService: EncounterService) {}

  /**
   * POST /encounters - builds a FHIR Encounter with Patient/Practitioner
   * references and creates it. Body validation runs in validateBody middleware
   * on the route. Unresolvable references surface via toHttpError.
   */
  createEncounter = async (req: Request, res: Response): Promise<Response> => {
    const encounter = await this.encounterService.createEncounter(
      req.body as CreateEncounterInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.CREATED,
      "Encounter created successfully",
      encounter
    );
  };

  /**
   * GET /encounters/:id - reads a single Encounter by its Medplum id.
   * The blank-id guard lives in requireIdParam middleware on the route.
   */
  getEncounter = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const encounter = await this.encounterService.getEncounterById(
      req.params.id
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Encounter retrieved successfully",
      encounter
    );
  };
}
