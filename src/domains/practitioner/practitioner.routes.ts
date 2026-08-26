import { Router } from "express";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import {
  createPractitioner,
  getAllPractitioners,
  getPractitioner,
} from "./practitioner.controller";
import {
  validateCreatePractitionerInput,
  validatePractitionerSearchQuery,
} from "./practitioner.service";

const router = Router();

// Mounted at /practitioners in app.ts
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
router.post(
  "/",
  validateBody(validateCreatePractitionerInput),
  createPractitioner
); // POST /practitioners
router.get(
  "/",
  validateQuery(validatePractitionerSearchQuery),
  getAllPractitioners
); // GET  /practitioners
router.get("/:id", requireIdParam, getPractitioner); // GET  /practitioners/:id

export default router;
