import { Router } from "express";
import { Container } from "typedi";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import { ObservationController } from "./observation.controller";
import {
  validateCreateHeartRateInput,
  validateObservationSearchQuery,
  validatePatchHeartRateInput,
  validateUpdateHeartRateInput,
} from "./observation.service";

const router = Router();

// Resolved once at module load, not per request - Container.get returns the
// same singleton either way, but resolving here keeps it off the hot path.
const observationController = Container.get(ObservationController);

// Sub-mounted at /heartrate in observation.routes.ts, so the full paths are
// /observation/heartrate[...]. The path is the only thing that marks these as
// heart rate - no request body carries a code or unit.
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
// asyncHandler wraps each handler here rather than in the controller, so the
// failure message sits next to the route it describes.
router.post(
  "/",
  validateBody(validateCreateHeartRateInput),
  asyncHandler(
    observationController.createHeartRate,
    "Failed to record heart rate"
  )
); // POST  /observation/heartrate
router.get(
  "/",
  validateQuery(validateObservationSearchQuery),
  asyncHandler(
    observationController.getAllHeartRates,
    "Failed to retrieve heart rate readings"
  )
); // GET   /observation/heartrate
router.get(
  "/:id",
  requireIdParam,
  asyncHandler<{ id: string }>(
    observationController.getHeartRate,
    "Failed to retrieve heart rate"
  )
); // GET   /observation/heartrate/:id
router.put(
  "/:id",
  requireIdParam,
  validateBody(validateUpdateHeartRateInput),
  asyncHandler<{ id: string }>(
    observationController.updateHeartRate,
    "Failed to update heart rate"
  )
); // PUT   /observation/heartrate/:id
router.patch(
  "/:id",
  requireIdParam,
  validateBody(validatePatchHeartRateInput),
  asyncHandler<{ id: string }>(
    observationController.patchHeartRate,
    "Failed to patch heart rate"
  )
); // PATCH /observation/heartrate/:id

export default router;
