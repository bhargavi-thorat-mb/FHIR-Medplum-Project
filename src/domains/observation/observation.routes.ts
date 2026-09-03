import { Router } from "express";
import bloodGlucoseRoutes from "./blood-glucose.routes";
import bloodPressureRoutes from "./blood-pressure.routes";
import heartRateRoutes from "./heart-rate.routes";
import temperatureRoutes from "./temperature.routes";

const observationRouter = Router();

// Mounted at /observation in app.ts.
//
// Every vital below is the same FHIR resource type - Medplum only ever sees
// resourceType "Observation" - and they are distinguished solely by LOINC
// code. Nesting them under one base path makes that visible in the API
// surface, and it is the path segment alone that selects a vital: no request
// body ever carries a code, unit, or type field.
//
// Each vital's routes file is a standalone Router sub-mounted here rather than
// in app.ts, so app.ts holds exactly one Observation mount.
observationRouter.use("/bloodpressure", bloodPressureRoutes);
observationRouter.use("/heartrate", heartRateRoutes);
observationRouter.use("/temperature", temperatureRoutes);
observationRouter.use("/bloodglucose", bloodGlucoseRoutes);

export default observationRouter;
