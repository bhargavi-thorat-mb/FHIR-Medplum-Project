import { Router } from "express";
import { Container } from "typedi";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import { ObservationController } from "./observation.controller";
import {
  validateCreateTemperatureInput,
  validateObservationSearchQuery,
  validatePatchTemperatureInput,
  validateUpdateTemperatureInput,
} from "./observation.service";

const router = Router();

// Resolved once at module load, not per request - Container.get returns the
// same singleton either way, but resolving here keeps it off the hot path.
const observationController = Container.get(ObservationController);

// Sub-mounted at /temperature in observation.routes.ts, so the full paths are
// /observation/temperature[...]. The path is the only thing that marks these
// as body temperature - no request body carries a code or unit.
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
// asyncHandler wraps each handler here rather than in the controller, so the
// failure message sits next to the route it describes.
router.post(
  "/",
  validateBody(validateCreateTemperatureInput),
  asyncHandler(
    observationController.createTemperature,
    "Failed to record temperature"
  )
); // POST  /observation/temperature
router.get(
  "/",
  validateQuery(validateObservationSearchQuery),
  asyncHandler(
    observationController.getAllTemperatures,
    "Failed to retrieve temperature readings"
  )
); // GET   /observation/temperature
router.get(
  "/:id",
  requireIdParam,
  asyncHandler<{ id: string }>(
    observationController.getTemperature,
    "Failed to retrieve temperature"
  )
); // GET   /observation/temperature/:id
router.put(
  "/:id",
  requireIdParam,
  validateBody(validateUpdateTemperatureInput),
  asyncHandler<{ id: string }>(
    observationController.updateTemperature,
    "Failed to update temperature"
  )
); // PUT   /observation/temperature/:id
router.patch(
  "/:id",
  requireIdParam,
  validateBody(validatePatchTemperatureInput),
  asyncHandler<{ id: string }>(
    observationController.patchTemperature,
    "Failed to patch temperature"
  )
); // PATCH /observation/temperature/:id

export default router;
