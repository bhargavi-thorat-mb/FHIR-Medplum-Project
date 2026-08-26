import { HTTP_STATUS } from "../../constants/http";
import { asyncHandler } from "../../middleware/asyncHandler";
import { sendSuccess } from "../../utils/response";
import * as documentReferenceService from "./document-reference.service";
import type { CreateDocumentReferenceInput } from "./document-reference.types";

/**
 * POST /document-references - uploads the base64 file as a Binary, then
 * creates a DocumentReference pointing at it.
 * Body validation runs in validateBody middleware on the route.
 */
export const createDocumentReference = asyncHandler(async (req, res) => {
  const { documentReference, binaryId } =
    await documentReferenceService.createDocumentReference(
      req.body as CreateDocumentReferenceInput
    );

  return sendSuccess(
    res,
    HTTP_STATUS.CREATED,
    "Document reference created successfully",
    documentReference,
    { binaryId } // surfaced separately for convenience
  );
}, "Failed to create document reference");

/**
 * GET /document-references - searches by encounter and/or patient, with
 * _count/_offset pagination. Query validation runs in validateQuery
 * middleware on the route.
 *
 * Same envelope as the other list endpoints: `data` holds a plain array,
 * with `total` (all matches) and `count` (this page) alongside it.
 * Responds 200 with an empty array when nothing matches - never 404.
 */
export const getAllDocumentReferences = asyncHandler(async (req, res) => {
  const documents = await documentReferenceService.getAllDocumentReferences(
    req.query
  );

  return sendSuccess(
    res,
    HTTP_STATUS.OK,
    "Document references retrieved successfully",
    documents,
    {
      total: documents.bundle.total ?? documents.length, // all matches
      count: documents.length, // this page
    }
  );
}, "Failed to retrieve document references");

/**
 * GET /document-references/:id - reads a single DocumentReference by id.
 * The blank-id guard lives in requireIdParam middleware on the route.
 */
export const getDocumentReference = asyncHandler<{ id: string }>(
  async (req, res) => {
    const documentReference =
      await documentReferenceService.getDocumentReferenceById(req.params.id);

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Document reference retrieved successfully",
      documentReference
    );
  },
  "Failed to retrieve document reference"
);

/**
 * GET /document-references/:id/download - resolves the Binary behind the
 * document and returns the raw file bytes with the recorded Content-Type.
 * Unlike the other handlers this responds with the file itself, not JSON.
 */
export const downloadDocumentFile = asyncHandler<{ id: string }>(
  async (req, res) => {
    const { buffer, contentType, filename } =
      await documentReferenceService.downloadDocumentFile(req.params.id);

    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Length", buffer.length);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(filename)}"`
    );

    return res.status(HTTP_STATUS.OK).send(buffer);
  },
  "Failed to download document"
);
