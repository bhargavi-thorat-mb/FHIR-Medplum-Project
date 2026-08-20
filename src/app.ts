import express from "express";
import dotenv from "dotenv";
import documentReferenceRoutes from "./domains/document-reference/document-reference.routes";
import encounterRoutes from "./domains/encounter/encounter.routes";
import patientRoutes from "./domains/patient/patient.routes";
import practitionerRoutes from "./domains/practitioner/practitioner.routes";

dotenv.config();

const app = express();

// 15mb ceiling: files arrive base64-encoded in the JSON body, which inflates
// them ~33%, so this allows roughly an 11mb file. Express defaults to 100kb.
app.use(express.json({ limit: "15mb" }));

app.get("/", (req, res) => {
  res.send("Server Running");
});

app.use("/patients", patientRoutes);
app.use("/practitioners", practitionerRoutes);
app.use("/encounters", encounterRoutes);
app.use("/document-references", documentReferenceRoutes);

export default app;