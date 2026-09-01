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

/**
 * Sanitized query params for GET /encounters.
 * `patient` backs FHIR's `subject` search param; the date bounds become a
 * repeated `date` param with ge/le prefixes in medplum.service.
 */
export interface EncounterSearchQuery {
  patient?: string; // Patient id, or a full "Patient/{id}" reference
  startDate?: string; // inclusive lower bound on Encounter.period
  endDate?: string; // inclusive upper bound on Encounter.period
  _count?: number; // page size
  _offset?: number; // records to skip
}
