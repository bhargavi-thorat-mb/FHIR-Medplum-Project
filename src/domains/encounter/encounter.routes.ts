import { Router } from "express";
import { Container } from "typedi";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { EncounterController } from "./encounter.controller";
import { validateCreateEncounterInput } from "./encounter.service";

const router = Router();

// Resolved once at module load, not per request - Container.get returns the
// same singleton either way, but resolving here keeps it off the hot path.
const encounterController = Container.get(EncounterController);

// Mounted at /encounters in app.ts
// Validation runs as middleware so controllers hold only orchestration.
// asyncHandler wraps each handler here rather than in the controller, so the
// failure message sits next to the route it describes.
// No list route on this domain - create and get-by-id only.
router.post(
  "/",
  validateBody(validateCreateEncounterInput),
  asyncHandler(encounterController.createEncounter, "Failed to create encounter")
); // POST /encounters
router.get(
  "/:id",
  requireIdParam,
  asyncHandler<{ id: string }>(
    encounterController.getEncounter,
    "Failed to retrieve encounter"
  )
); // GET  /encounters/:id

export default router;
