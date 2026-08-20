import { Request, Response } from "express";
import { toHttpError } from "../../services/medplum.service";
import * as practitionerService from "./practitioner.service";
import type { CreatePractitionerInput } from "./practitioner.types";

/**
 * POST /practitioners - validates the body, builds a FHIR Practitioner,
 * and creates it. Responds 201 with the created resource, or 400 on
 * validation failure.
 */
export const createPractitioner = async (req: Request, res: Response) => {
  // Validate up front so invalid input never reaches Medplum
  const errors = practitionerService.validateCreatePractitionerInput(req.body);
  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  try {
    const practitioner = await practitionerService.createPractitioner(
      req.body as CreatePractitionerInput
    );

    return res.status(201).json({
      success: true,
      message: "Practitioner created successfully",
      data: practitioner,
    });
  } catch (error) {
    console.error("CREATE PRACTITIONER ERROR:", error);

    const { status, message } = toHttpError(error);
    return res.status(status).json({
      success: false,
      message: "Failed to create practitioner",
      error: message,
    });
  }
};

/**
 * GET /practitioners - searches Practitioners with optional name/identifier
 * filters and _count/_offset pagination.
 *
 * Same envelope as GET /patients: `data` holds a plain Practitioner array,
 * with `total` (all matches) and `count` (this page) alongside it.
 * Responds 200 with an empty array when nothing matches - never 404.
 */
export const getAllPractitioners = async (req: Request, res: Response) => {
  // Validate up front so bad params never reach Medplum
  const errors = practitionerService.validatePractitionerSearchQuery(req.query);
  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  try {
    const practitioners = await practitionerService.getAllPractitioners(
      req.query
    );

    return res.status(200).json({
      success: true,
      message: "Practitioners retrieved successfully",
      total: practitioners.bundle.total ?? practitioners.length, // all matches
      count: practitioners.length, // this page
      data: practitioners, // already a plain array, not Bundle.entry
    });
  } catch (error) {
    console.error("GET ALL PRACTITIONERS ERROR:", error);

    const { status, message } = toHttpError(error);
    return res.status(status).json({
      success: false,
      message: "Failed to retrieve practitioners",
      error: message,
    });
  }
};

/**
 * GET /practitioners/:id - reads a single Practitioner by its Medplum id.
 * Responds 200 with the resource, 400 on a blank id, or 404 when not found.
 */
export const getPractitioner = async (
  req: Request<{ id: string }>,
  res: Response
) => {
  const { id } = req.params;

  if (!id || id.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: ["id path parameter is required"],
    });
  }

  try {
    const practitioner = await practitionerService.getPractitionerById(id);

    return res.status(200).json({
      success: true,
      message: "Practitioner retrieved successfully",
      data: practitioner,
    });
  } catch (error) {
    console.error("GET PRACTITIONER ERROR:", error);

    const { status, message } = toHttpError(error);
    return res.status(status).json({
      success: false,
      message: "Failed to retrieve practitioner",
      error: message,
    });
  }
};
