import { Router } from "express";
import {
  createDocumentReference,
  downloadDocumentFile,
  getAllDocumentReferences,
  getDocumentReference,
} from "./document-reference.controller";

const router = Router();

// Mounted at /document-references in app.ts.
// "/", "/:id" and "/:id/download" all differ in segment count, so none of
// them can shadow another - the list route is declared first by convention.
router.post("/", createDocumentReference); // POST /document-references
router.get("/", getAllDocumentReferences); // GET  /document-references?encounter=
router.get("/:id", getDocumentReference); // GET  /document-references/:id
router.get("/:id/download", downloadDocumentFile); // GET  /document-references/:id/download

export default router;
