import { Router } from "express";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import {
  createDocumentReference,
  downloadDocumentFile,
  getAllDocumentReferences,
  getDocumentReference,
} from "./document-reference.controller";
import {
  validateCreateDocumentReferenceInput,
  validateDocumentReferenceSearchQuery,
} from "./document-reference.service";

const router = Router();

// Mounted at /document-references in app.ts.
// "/", "/:id" and "/:id/download" all differ in segment count, so none of
// them can shadow another - the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
router.post(
  "/",
  validateBody(validateCreateDocumentReferenceInput),
  createDocumentReference
); // POST /document-references
router.get(
  "/",
  validateQuery(validateDocumentReferenceSearchQuery),
  getAllDocumentReferences
); // GET  /document-references?encounter=
router.get("/:id", requireIdParam, getDocumentReference); // GET  /document-references/:id
router.get("/:id/download", requireIdParam, downloadDocumentFile); // GET  /document-references/:id/download

export default router;
