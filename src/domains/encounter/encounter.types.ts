import type { Encounter } from "@medplum/fhirtypes";
import type { EncounterClassKey } from "../../constants/mappings";

// Encounter.status is required in FHIR, so the union is used directly
export type EncounterStatus = Encounter["status"];

// The class mapping and its key union live in constants/mappings.ts;
// re-exported so the domain's public surface is unchanged.
export type { EncounterClassKey } from "../../constants/mappings";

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
