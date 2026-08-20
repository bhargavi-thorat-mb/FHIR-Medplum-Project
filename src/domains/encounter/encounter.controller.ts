import { Request, Response } from "express";
import { toHttpError } from "../../services/medplum.service";
import * as encounterService from "./encounter.service";
import type { CreateEncounterInput } from "./encounter.types";

/**
 * POST /encounters - validates the body, builds a FHIR Encounter with
 * Patient/Practitioner references, and creates it.
 * Responds 201 with the created resource, or 400 on validation failure.
 * Unresolvable references surface as Medplum's own error via toHttpError.
 */
export const createEncounter = async (req: Request, res: Response) => {
  // Validate up front so invalid input never reaches Medplum
  const errors = encounterService.validateCreateEncounterInput(req.body);
  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  try {
    const encounter = await encounterService.createEncounter(
      req.body as CreateEncounterInput
    );

    return res.status(201).json({
      success: true,
      message: "Encounter created successfully",
      data: encounter,
    });
  } catch (error) {
    console.error("CREATE ENCOUNTER ERROR:", error);

    const { status, message } = toHttpError(error);
    return res.status(status).json({
      success: false,
      message: "Failed to create encounter",
      error: message,
    });
  }
};

/**
 * GET /encounters/:id - reads a single Encounter by its Medplum id.
 * Responds 200 with the resource, 400 on a blank id, or 404 when not found.
 */
export const getEncounter = async (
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
    const encounter = await encounterService.getEncounterById(id);

    return res.status(200).json({
      success: true,
      message: "Encounter retrieved successfully",
      data: encounter,
    });
  } catch (error) {
    console.error("GET ENCOUNTER ERROR:", error);

    const { status, message } = toHttpError(error);
    return res.status(status).json({
      success: false,
      message: "Failed to retrieve encounter",
      error: message,
    });
  }
};
