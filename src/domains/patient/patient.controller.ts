import { Request, Response } from "express";
import { toHttpError } from "../../services/medplum.service";
import * as patientService from "./patient.service";
import type { CreatePatientInput } from "./patient.types";

/**
 * POST /patients - validates the body, builds a FHIR Patient, and creates it.
 * Responds 201 with the created resource, or 400 on validation failure.
 */
export const createPatient = async (req: Request, res: Response) => {
  // Validate up front so invalid input never reaches Medplum
  const errors = patientService.validateCreatePatientInput(req.body);
  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  try {
    const patient = await patientService.createPatient(
      req.body as CreatePatientInput
    );

    return res.status(201).json({
      success: true,
      message: "Patient created successfully",
      data: patient,
    });
  } catch (error) {
    console.error("CREATE PATIENT ERROR:", error);

    const { status, message } = toHttpError(error);
    return res.status(status).json({
      success: false,
      message: "Failed to create patient",
      error: message,
    });
  }
};

/**
 * GET /patients - searches Patients with optional name/birthdate filters
 * and _count/_offset pagination.
 *
 * The FHIR Bundle is deliberately NOT returned raw: `data` holds a plain
 * Patient array so it matches the shape of the other endpoints, with
 * `total` (all matches) and `count` (this page) alongside it.
 * Responds 200 with an empty array when nothing matches - never 404.
 */
export const getAllPatients = async (req: Request, res: Response) => {
  // Validate up front so bad params never reach Medplum
  const errors = patientService.validatePatientSearchQuery(req.query);
  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  try {
    const patients = await patientService.getAllPatients(req.query);

    return res.status(200).json({
      success: true,
      message: "Patients retrieved successfully",
      total: patients.bundle.total ?? patients.length, // all matches
      count: patients.length, // this page
      data: patients, // already a plain array, not Bundle.entry
    });
  } catch (error) {
    console.error("GET ALL PATIENTS ERROR:", error);

    const { status, message } = toHttpError(error);
    return res.status(status).json({
      success: false,
      message: "Failed to retrieve patients",
      error: message,
    });
  }
};

/**
 * GET /patients/:id - reads a single Patient by its Medplum id.
 * Responds 200 with the resource, 400 on a blank id, or 404 when not found.
 */
export const getPatient = async (req: Request<{ id: string }>, res: Response) => {
  const { id } = req.params;

  if (!id || id.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: ["id path parameter is required"],
    });
  }

  try {
    const patient = await patientService.getPatientById(id);

    return res.status(200).json({
      success: true,
      message: "Patient retrieved successfully",
      data: patient,
    });
  } catch (error) {
    console.error("GET PATIENT ERROR:", error);

    const { status, message } = toHttpError(error);
    return res.status(status).json({
      success: false,
      message: "Failed to retrieve patient",
      error: message,
    });
  }
};
