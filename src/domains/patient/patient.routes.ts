import { Router } from "express";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import {
  createPatient,
  getAllPatients,
  getPatient,
} from "./patient.controller";
import {
  validateCreatePatientInput,
  validatePatientSearchQuery,
} from "./patient.service";

const router = Router();

// Mounted at /patients in app.ts
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
router.post("/", validateBody(validateCreatePatientInput), createPatient); // POST /patients
router.get("/", validateQuery(validatePatientSearchQuery), getAllPatients); // GET  /patients
router.get("/:id", requireIdParam, getPatient); // GET  /patients/:id

export default router;
