import { HTTP_STATUS } from "../../constants/http";
import { asyncHandler } from "../../middleware/asyncHandler";
import { sendSuccess } from "../../utils/response";
import * as patientService from "./patient.service";
import type { CreatePatientInput } from "./patient.types";

/**
 * POST /patients - builds a FHIR Patient and creates it.
 * Body validation runs in validateBody middleware on the route.
 */
export const createPatient = asyncHandler(async (req, res) => {
  const patient = await patientService.createPatient(
    req.body as CreatePatientInput
  );

  return sendSuccess(
    res,
    HTTP_STATUS.CREATED,
    "Patient created successfully",
    patient
  );
}, "Failed to create patient");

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
export const getAllPatients = asyncHandler(async (req, res) => {
  const patients = await patientService.getAllPatients(req.query);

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
}, "Failed to retrieve patients");

/**
 * GET /patients/:id - reads a single Patient by its Medplum id.
 * The blank-id guard lives in requireIdParam middleware on the route.
 */
export const getPatient = asyncHandler<{ id: string }>(async (req, res) => {
  const patient = await patientService.getPatientById(req.params.id);

  return sendSuccess(
    res,
    HTTP_STATUS.OK,
    "Patient retrieved successfully",
    patient
  );
}, "Failed to retrieve patient");
