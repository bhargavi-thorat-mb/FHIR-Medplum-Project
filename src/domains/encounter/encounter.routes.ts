import { Router } from "express";
import { createEncounter, getEncounter } from "./encounter.controller";

const router = Router();

// Mounted at /encounters in app.ts
router.post("/", createEncounter); // POST /encounters
router.get("/:id", getEncounter); // GET  /encounters/:id

export default router;
