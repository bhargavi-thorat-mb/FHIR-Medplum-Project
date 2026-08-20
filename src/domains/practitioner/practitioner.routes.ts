import { Router } from "express";
import {
  createPractitioner,
  getAllPractitioners,
  getPractitioner,
} from "./practitioner.controller";

const router = Router();

// Mounted at /practitioners in app.ts
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
router.post("/", createPractitioner); // POST /practitioners
router.get("/", getAllPractitioners); // GET  /practitioners
router.get("/:id", getPractitioner); // GET  /practitioners/:id

export default router;
