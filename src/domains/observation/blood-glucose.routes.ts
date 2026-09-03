import { Router } from "express";
import { Container } from "typedi";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import { ObservationController } from "./observation.controller";
import {
  validateCreateBloodGlucoseInput,
  validateObservationSearchQuery,
  validatePatchBloodGlucoseInput,
  validateUpdateBloodGlucoseInput,
} from "./observation.service";

const router = Router();

// Resolved once at module load, not per request - Container.get returns the
// same singleton either way, but resolving here keeps it off the hot path.
const observationController = Container.get(ObservationController);

// Sub-mounted at /bloodglucose in observation.routes.ts, so the full paths are
// /observation/bloodglucose[...]. The path is the only thing that marks these
// as blood glucose - no request body carries a code or unit.
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
// asyncHandler wraps each handler here rather than in the controller, so the
// failure message sits next to the route it describes.
router.post(
  "/",
  validateBody(validateCreateBloodGlucoseInput),
  asyncHandler(
    observationController.createBloodGlucose,
    "Failed to record blood glucose"
  )
); // POST  /observation/bloodglucose
router.get(
  "/",
  validateQuery(validateObservationSearchQuery),
  asyncHandler(
    observationController.getAllBloodGlucoses,
    "Failed to retrieve blood glucose readings"
  )
); // GET   /observation/bloodglucose
router.get(
  "/:id",
  requireIdParam,
  asyncHandler<{ id: string }>(
    observationController.getBloodGlucose,
    "Failed to retrieve blood glucose"
  )
); // GET   /observation/bloodglucose/:id
router.put(
  "/:id",
  requireIdParam,
  validateBody(validateUpdateBloodGlucoseInput),
  asyncHandler<{ id: string }>(
    observationController.updateBloodGlucose,
    "Failed to update blood glucose"
  )
); // PUT   /observation/bloodglucose/:id
router.patch(
  "/:id",
  requireIdParam,
  validateBody(validatePatchBloodGlucoseInput),
  asyncHandler<{ id: string }>(
    observationController.patchBloodGlucose,
    "Failed to patch blood glucose"
  )
); // PATCH /observation/bloodglucose/:id

export default router;
