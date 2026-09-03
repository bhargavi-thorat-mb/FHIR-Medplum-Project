import { Router } from "express";
import { Container } from "typedi";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import { ObservationController } from "./observation.controller";
import {
  validateCreateBloodPressureInput,
  validateObservationSearchQuery,
  validatePatchBloodPressureInput,
  validateUpdateBloodPressureInput,
} from "./observation.service";

const router = Router();

// Resolved once at module load, not per request - Container.get returns the
// same singleton either way, but resolving here keeps it off the hot path.
const observationController = Container.get(ObservationController);

// Sub-mounted at /bloodpressure in observation.routes.ts, so the full paths
// are /observation/bloodpressure[...]. The path is the only thing that marks
// these as blood pressure - no request body carries a code or unit.
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
// asyncHandler wraps each handler here rather than in the controller, so the
// failure message sits next to the route it describes.
router.post(
  "/",
  validateBody(validateCreateBloodPressureInput),
  asyncHandler(
    observationController.createBloodPressure,
    "Failed to record blood pressure"
  )
); // POST  /observation/bloodpressure
router.get(
  "/",
  validateQuery(validateObservationSearchQuery),
  asyncHandler(
    observationController.getAllBloodPressures,
    "Failed to retrieve blood pressure readings"
  )
); // GET   /observation/bloodpressure
router.get(
  "/:id",
  requireIdParam,
  asyncHandler<{ id: string }>(
    observationController.getBloodPressure,
    "Failed to retrieve blood pressure"
  )
); // GET   /observation/bloodpressure/:id
router.put(
  "/:id",
  requireIdParam,
  validateBody(validateUpdateBloodPressureInput),
  asyncHandler<{ id: string }>(
    observationController.updateBloodPressure,
    "Failed to update blood pressure"
  )
); // PUT   /observation/bloodpressure/:id
router.patch(
  "/:id",
  requireIdParam,
  validateBody(validatePatchBloodPressureInput),
  asyncHandler<{ id: string }>(
    observationController.patchBloodPressure,
    "Failed to patch blood pressure"
  )
); // PATCH /observation/bloodpressure/:id

export default router;
