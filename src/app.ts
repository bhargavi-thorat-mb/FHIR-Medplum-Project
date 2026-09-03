import express from "express";
import swaggerUi from "swagger-ui-express";
// Imported for its side effect too: loads dotenv and validates the environment.
import "./config/env";
import { swaggerSpec } from "./config/swagger";
import documentReferenceRoutes from "./domains/document-reference/document-reference.routes";
import encounterRoutes from "./domains/encounter/encounter.routes";
import observationRoutes from "./domains/observation/observation.routes";
import patientRoutes from "./domains/patient/patient.routes";
import practitionerRoutes from "./domains/practitioner/practitioner.routes";
import { apiKeyAuth } from "./middleware/apiKeyAuth";
import { authRateLimit } from "./middleware/authRateLimit";
import { errorHandler } from "./middleware/errorHandler";
import { globalRateLimit } from "./middleware/globalRateLimit";
import { createRouteRateLimit } from "./middleware/routeRateLimit";

const app = express();

// Its own counter, independent of every other domain's. Built once at module
// load - calling the factory per request would reset the store each time.
const patientsRateLimit = createRouteRateLimit({ limit: 20 });
const practitionerRateLimit = createRouteRateLimit({ limit: 5 });

// One combined counter for all four vitals rather than four independent ones.
// Vitals are usually co-recorded in a single bedside event, so per-vital
// limiters would hand one workflow 4x the budget - and 4x20 would nearly
// saturate globalRateLimit's 100/min on its own. Raised above a single
// domain's 20 because it covers four sub-routes.
const observationRateLimit = createRouteRateLimit({ limit: 40 });

// 15mb ceiling: files arrive base64-encoded in the JSON body, which inflates
// them ~33%, so this allows roughly an 11mb file. Express defaults to 100kb.
app.use(express.json({ limit: "15mb" }));

// Unauthenticated health check - deliberately outside apiKeyAuth so uptime
// probes and load balancers can reach it without a credential.
app.get("/", (req, res) => {
  res.send("Server Running");
});

// Unauthenticated API docs - deliberately above apiKeyAuth so the reference
// can be read without a credential, same as the health check.
// POC-only: this exposes the full Observation surface, including example
// patient and encounter ids, to anyone who can reach the host. Gate it behind
// apiKeyAuth (or drop it in production) before this leaves the POC.
app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// The outermost, broadest cap - registered first so flooding traffic is
// rejected as early and cheaply as possible, before any auth-specific work.
app.use(globalRateLimit);

// Ahead of apiKeyAuth so it observes the 401 that apiKeyAuth writes.
app.use(authRateLimit, apiKeyAuth);

// Every domain router sits behind the API key.
app.use("/patients", patientsRateLimit, patientRoutes);
app.use("/practitioners", practitionerRateLimit, practitionerRoutes);
app.use("/encounters",encounterRoutes);
app.use("/document-references", documentReferenceRoutes);
// One mount for all four vitals - the sub-paths live in observation.routes.ts
app.use("/observation", observationRateLimit, observationRoutes);

// Must stay last, after every route
app.use(errorHandler);

export default app;
