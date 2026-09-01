import { Router } from "express";
import { Container } from "typedi";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import { DocumentReferenceController } from "./document-reference.controller";
import {
  validateCreateDocumentReferenceInput,
  validateDocumentReferenceSearchQuery,
  validatePatchDocumentReferenceInput,
  validateUpdateDocumentReferenceInput,
} from "./document-reference.service";

const router = Router();

// Resolved once at module load, not per request - Container.get returns the
// same singleton either way, but resolving here keeps it off the hot path.
const documentReferenceController = Container.get(DocumentReferenceController);

// Mounted at /document-references in app.ts.
// "/", "/:id" and "/:id/download" all differ in segment count, so none of
// them can shadow another - the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
// asyncHandler wraps each handler here rather than in the controller, so the
// failure message sits next to the route it describes.
router.post(
  "/",
  validateBody(validateCreateDocumentReferenceInput),
  asyncHandler(
    documentReferenceController.createDocumentReference,
    "Failed to create document reference"
  )
); // POST /document-references
router.get(
  "/",
  validateQuery(validateDocumentReferenceSearchQuery),
  asyncHandler(
    documentReferenceController.getAllDocumentReferences,
    "Failed to retrieve document references"
  )
); // GET  /document-references?encounter=
router.get(
  "/:id",
  requireIdParam,
  asyncHandler<{ id: string }>(
    documentReferenceController.getDocumentReference,
    "Failed to retrieve document reference"
  )
); // GET  /document-references/:id
router.put(
  "/:id",
  requireIdParam,
  validateBody(validateUpdateDocumentReferenceInput),
  asyncHandler<{ id: string }>(
    documentReferenceController.updateDocumentReference,
    "Failed to update document reference"
  )
); // PUT  /document-references/:id
router.patch(
  "/:id",
  requireIdParam,
  validateBody(validatePatchDocumentReferenceInput),
  asyncHandler<{ id: string }>(
    documentReferenceController.patchDocumentReference,
    "Failed to patch document reference"
  )
); // PATCH /document-references/:id
router.get(
  "/:id/download",
  requireIdParam,
  asyncHandler<{ id: string }>(
    documentReferenceController.downloadDocumentFile,
    "Failed to download document"
  )
); // GET  /document-references/:id/download

export default router;
