import { Router } from "express";
import { Container } from "typedi";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import { PractitionerController } from "./practitioner.controller";
import {
  validateCreatePractitionerInput,
  validatePractitionerSearchQuery,
} from "./practitioner.service";

const router = Router();

// Resolved once at module load, not per request - Container.get returns the
// same singleton either way, but resolving here keeps it off the hot path.
const practitionerController = Container.get(PractitionerController);

// Mounted at /practitioners in app.ts
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
// asyncHandler wraps each handler here rather than in the controller, so the
// failure message sits next to the route it describes.
router.post(
  "/",
  validateBody(validateCreatePractitionerInput),
  asyncHandler(
    practitionerController.createPractitioner,
    "Failed to create practitioner"
  )
); // POST /practitioners
router.get(
  "/",
  validateQuery(validatePractitionerSearchQuery),
  asyncHandler(
    practitionerController.getAllPractitioners,
    "Failed to retrieve practitioners"
  )
); // GET  /practitioners
router.get(
  "/:id",
  requireIdParam,
  asyncHandler<{ id: string }>(
    practitionerController.getPractitioner,
    "Failed to retrieve practitioner"
  )
); // GET  /practitioners/:id

export default router;
