import { Request, Response } from "express";
import { toHttpError } from "../../services/medplum.service";
import * as documentReferenceService from "./document-reference.service";
import type { CreateDocumentReferenceInput } from "./document-reference.types";

/**
 * POST /document-references - uploads the base64 file as a Binary, then
 * creates a DocumentReference pointing at it.
 * Responds 201 with the created resource plus the linked Binary id,
 * or 400 on validation failure.
 */
export const createDocumentReference = async (req: Request, res: Response) => {
  // Validate up front so invalid input never reaches Medplum
  const errors =
    documentReferenceService.validateCreateDocumentReferenceInput(req.body);
  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  try {
    const { documentReference, binaryId } =
      await documentReferenceService.createDocumentReference(
        req.body as CreateDocumentReferenceInput
      );

    return res.status(201).json({
      success: true,
      message: "Document reference created successfully",
      binaryId, // surfaced separately for convenience
      data: documentReference,
    });
  } catch (error) {
    console.error("CREATE DOCUMENT REFERENCE ERROR:", error);

    const { status, message } = toHttpError(error);
    return res.status(status).json({
      success: false,
      message: "Failed to create document reference",
      error: message,
    });
  }
};

/**
 * GET /document-references - searches by encounter and/or patient, with
 * _count/_offset pagination.
 *
 * Same envelope as the other list endpoints: `data` holds a plain array,
 * with `total` (all matches) and `count` (this page) alongside it.
 * Responds 200 with an empty array when nothing matches - never 404.
 */
export const getAllDocumentReferences = async (
  req: Request,
  res: Response
) => {
  // Validate up front so bad params never reach Medplum
  const errors =
    documentReferenceService.validateDocumentReferenceSearchQuery(req.query);
  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  try {
    const documents = await documentReferenceService.getAllDocumentReferences(
      req.query
    );

    return res.status(200).json({
      success: true,
      message: "Document references retrieved successfully",
      total: documents.bundle.total ?? documents.length, // all matches
      count: documents.length, // this page
      data: documents, // already a plain array, not Bundle.entry
    });
  } catch (error) {
    console.error("GET ALL DOCUMENT REFERENCES ERROR:", error);

    const { status, message } = toHttpError(error);
    return res.status(status).json({
      success: false,
      message: "Failed to retrieve document references",
      error: message,
    });
  }
};

/**
 * GET /document-references/:id - reads a single DocumentReference by id.
 * Responds 200 with the resource, 400 on a blank id, or 404 when not found.
 */
export const getDocumentReference = async (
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
    const documentReference =
      await documentReferenceService.getDocumentReferenceById(id);

    return res.status(200).json({
      success: true,
      message: "Document reference retrieved successfully",
      data: documentReference,
    });
  } catch (error) {
    console.error("GET DOCUMENT REFERENCE ERROR:", error);

    const { status, message } = toHttpError(error);
    return res.status(status).json({
      success: false,
      message: "Failed to retrieve document reference",
      error: message,
    });
  }
};

/**
 * GET /document-references/:id/download - resolves the Binary behind the
 * document and returns the raw file bytes with the recorded Content-Type.
 * Unlike the other handlers this responds with the file itself, not JSON.
 */
export const downloadDocumentFile = async (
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
    const { buffer, contentType, filename } =
      await documentReferenceService.downloadDocumentFile(id);

    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Length", buffer.length);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(filename)}"`
    );

    return res.status(200).send(buffer);
  } catch (error) {
    console.error("DOWNLOAD DOCUMENT ERROR:", error);

    const { status, message } = toHttpError(error);
    return res.status(status).json({
      success: false,
      message: "Failed to download document",
      error: message,
    });
  }
};
