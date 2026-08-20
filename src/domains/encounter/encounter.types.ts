import type { Encounter } from "@medplum/fhirtypes";

// Encounter.status is required in FHIR, so the union is used directly
export type EncounterStatus = Encounter["status"];

// HL7 v3 ActCode - the standard code system for Encounter.class
export const ACT_CODE_SYSTEM =
  "http://terminology.hl7.org/CodeSystem/v3-ActCode";

/**
 * Friendly class names accepted from clients.
 * Clients never send raw FHIR Coding objects - the service maps these
 * to the correct v3-ActCode code/display pair.
 */
export type EncounterClassKey =
  | "ambulatory"
  | "emergency"
  | "inpatient"
  | "observation"
  | "short-stay"
  | "home-health"
  | "virtual"
  | "field"
  | "pre-admission";

/** friendly name -> v3-ActCode code + official display */
export const ENCOUNTER_CLASS_MAP: Record<
  EncounterClassKey,
  { code: string; display: string }
> = {
  ambulatory: { code: "AMB", display: "ambulatory" },
  emergency: { code: "EMER", display: "emergency" },
  inpatient: { code: "IMP", display: "inpatient encounter" },
  observation: { code: "OBSENC", display: "observation encounter" },
  "short-stay": { code: "SS", display: "short stay" },
  "home-health": { code: "HH", display: "home health" },
  virtual: { code: "VR", display: "virtual" },
  field: { code: "FLD", display: "field" },
  "pre-admission": { code: "PRENC", display: "pre-admission" },
};

/**
 * Request body for POST /encounters.
 * Deliberately NOT a raw FHIR Encounter - clients send flat ids and friendly
 * strings, and the service maps them to References and a coded class.
 */
export interface CreateEncounterInput {
  patientId: string; // required, becomes subject: Patient/{id}
  practitionerId: string; // required, becomes participant[0].individual
  status: EncounterStatus; // required by FHIR
  class: EncounterClassKey; // required by FHIR, mapped to a Coding
  startDate?: string; // optional, FHIR dateTime -> period.start
  endDate?: string; // optional, FHIR dateTime -> period.end
}
