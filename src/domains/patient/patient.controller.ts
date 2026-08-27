import type { Request, Response } from "express";
import { Service } from "typedi";
import { HTTP_STATUS } from "../../constants/http";
import { sendSuccess } from "../../utils/response";
import { PatientService } from "./patient.service";
import type { CreatePatientInput } from "./patient.types";

/**
 * HTTP layer for /patients - unwraps the request, delegates, sends the envelope.
 *
 * Every handler is an arrow-function class property rather than a method, and
 * that is load-bearing: routes pass these to Express as bare references
 * (asyncHandler(patientController.createPatient, ...)), which detaches them
 * from the instance. A regular method would arrive with `this` undefined and
 * blow up on the first this.patientService access. Arrow properties are bound
 * to the instance at construction, so they survive being passed around.
 *
 * asyncHandler is deliberately not applied here - it wraps each handler at the
 * route registration point instead, keeping the failure message next to the
 * route it describes.
 */
@Service()
export class PatientController {
  constructor(private readonly patientService: PatientService) {}

  /**
   * POST /patients - builds a FHIR Patient and creates it.
   * Body validation runs in validateBody middleware on the route.
   */
  createPatient = async (req: Request, res: Response): Promise<Response> => {
    const patient = await this.patientService.createPatient(
      req.body as CreatePatientInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.CREATED,
      "Patient created successfully",
      patient
    );
  };

  /**
   * GET /patients - searches Patients with optional name/birthdate filters
   * and _count/_offset pagination. Query validation runs in validateQuery
   * middleware on the route.
   *
   * The FHIR Bundle is deliberately NOT returned raw: `data` holds a plain
   * Patient array so it matches the shape of the other endpoints, with
   * `total` (all matches) and `count` (this page) alongside it.
   * Responds 200 with an empty array when nothing matches - never 404.
   */
  getAllPatients = async (req: Request, res: Response): Promise<Response> => {
    const patients = await this.patientService.getAllPatients(req.query);

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Patients retrieved successfully",
      patients,
      {
        total: patients.bundle.total ?? patients.length, // all matches
        count: patients.length, // this page
      }
    );
  };

  /**
   * GET /patients/:id - reads a single Patient by its Medplum id.
   * The blank-id guard lives in requireIdParam middleware on the route.
   */
  getPatient = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const patient = await this.patientService.getPatientById(req.params.id);

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Patient retrieved successfully",
      patient
    );
  };
}
