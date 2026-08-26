import { Router } from "express";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { createEncounter, getEncounter } from "./encounter.controller";
import { validateCreateEncounterInput } from "./encounter.service";

const router = Router();

// Mounted at /encounters in app.ts
// Validation runs as middleware so controllers hold only orchestration.
router.post("/", validateBody(validateCreateEncounterInput), createEncounter); // POST /encounters
router.get("/:id", requireIdParam, getEncounter); // GET  /encounters/:id

export default router;
