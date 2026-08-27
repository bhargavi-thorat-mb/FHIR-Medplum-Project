import { Router } from "express";
import { Container } from "typedi";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import { PatientController } from "./patient.controller";
import {
  validateCreatePatientInput,
  validatePatientSearchQuery,
} from "./patient.service";

const router = Router();

// Resolved once at module load, not per request - Container.get returns the
// same singleton either way, but resolving here keeps it off the hot path.
const patientController = Container.get(PatientController);

// Mounted at /patients in app.ts
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
// asyncHandler wraps each handler here rather than in the controller, so the
// failure message sits next to the route it describes.
router.post(
  "/",
  validateBody(validateCreatePatientInput),
  asyncHandler(patientController.createPatient, "Failed to create patient")
); // POST /patients
router.get(
  "/",
  validateQuery(validatePatientSearchQuery),
  asyncHandler(patientController.getAllPatients, "Failed to retrieve patients")
); // GET  /patients
router.get(
  "/:id",
  requireIdParam,
  asyncHandler<{ id: string }>(
    patientController.getPatient,
    "Failed to retrieve patient"
  )
); // GET  /patients/:id

export default router;
