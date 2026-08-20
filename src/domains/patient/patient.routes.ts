import { Router } from "express";
import {
  createPatient,
  getAllPatients,
  getPatient,
} from "./patient.controller";

const router = Router();

// Mounted at /patients in app.ts
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
router.post("/", createPatient); // POST /patients
router.get("/", getAllPatients); // GET  /patients
router.get("/:id", getPatient); // GET  /patients/:id

export default router;
