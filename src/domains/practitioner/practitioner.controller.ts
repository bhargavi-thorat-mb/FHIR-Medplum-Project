import type { Request, Response } from "express";
import { Service } from "typedi";
import { HTTP_STATUS } from "../../constants/http";
import { sendSuccess } from "../../utils/response";
import { PractitionerService } from "./practitioner.service";
import type { CreatePractitionerInput } from "./practitioner.types";

/**
 * HTTP layer for /practitioners - unwraps the request, delegates, sends the
 * envelope.
 *
 * Every handler is an arrow-function class property rather than a method, and
 * that is load-bearing: routes pass these to Express as bare references
 * (asyncHandler(practitionerController.createPractitioner, ...)), which
 * detaches them from the instance. A regular method would arrive with `this`
 * undefined and blow up on the first this.practitionerService access. Arrow
 * properties are bound to the instance at construction, so they survive being
 * passed around.
 *
 * asyncHandler is deliberately not applied here - it wraps each handler at the
 * route registration point instead, keeping the failure message next to the
 * route it describes.
 */
@Service()
export class PractitionerController {
  constructor(private readonly practitionerService: PractitionerService) {}

  /**
   * POST /practitioners - builds a FHIR Practitioner and creates it.
   * Body validation runs in validateBody middleware on the route.
   */
  createPractitioner = async (
    req: Request,
    res: Response
  ): Promise<Response> => {
    const practitioner = await this.practitionerService.createPractitioner(
      req.body as CreatePractitionerInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.CREATED,
      "Practitioner created successfully",
      practitioner
    );
  };

  /**
   * GET /practitioners - searches Practitioners with optional name/identifier
   * filters and _count/_offset pagination. Query validation runs in
   * validateQuery middleware on the route.
   *
   * Same envelope as GET /patients: `data` holds a plain Practitioner array,
   * with `total` (all matches) and `count` (this page) alongside it.
   * Responds 200 with an empty array when nothing matches - never 404.
   */
  getAllPractitioners = async (
    req: Request,
    res: Response
  ): Promise<Response> => {
    const practitioners = await this.practitionerService.getAllPractitioners(
      req.query
    );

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
  };

  /**
   * GET /practitioners/:id - reads a single Practitioner by its Medplum id.
   * The blank-id guard lives in requireIdParam middleware on the route.
   */
  getPractitioner = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const practitioner = await this.practitionerService.getPractitionerById(
      req.params.id
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Practitioner retrieved successfully",
      practitioner
    );
  };
}
