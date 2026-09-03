import type { Observation } from "@medplum/fhirtypes";

// Observation.status is required in FHIR, so the union is used directly
export type ObservationStatus = Observation["status"];

/**
 * Sanitized query params shared by every vital's list endpoint.
 *
 * Carries no `code`: the LOINC filter is added by the service from the vital's
 * own constant, never from the query string, so a client cannot widen a search
 * to another vital.
 */
export interface ObservationSearchQuery {
  patient?: string; // Patient id, or a full "Patient/{id}" reference
  encounter?: string; // Encounter id, or a full "Encounter/{id}" reference
  startDate?: string; // inclusive lower bound on Observation.effectiveDateTime
  endDate?: string; // inclusive upper bound on Observation.effectiveDateTime
  _count?: number; // page size
  _offset?: number; // records to skip
}

/**
 * The fields every vital's create body shares.
 *
 * Deliberately carries no code, unit, system or type: the route segment alone
 * selects the vital, and its LOINC code and UCUM unit are attached
 * server-side from constants/mappings.ts.
 */
export interface CreateVitalInputBase {
  patientId: string; // required, becomes subject: Patient/{id}
  encounterId: string; // required, becomes encounter: Encounter/{id}
  effectiveDateTime?: string; // optional ISO 8601, defaults to now
  status?: ObservationStatus; // optional, defaults to "final"
}

/**
 * Request body for POST/PUT on the three single-value vitals.
 * The reading lands on Observation.valueQuantity.
 */
export interface CreateSingleValueVitalInput extends CreateVitalInputBase {
  value: number; // required, the reading itself
}

/** Partial update body for the three single-value vitals. */
export interface PatchSingleValueVitalInput {
  value?: number;
  effectiveDateTime?: string;
}

/**
 * Request body for POST /observation/bloodpressure.
 * Two readings, carried in Observation.component rather than valueQuantity.
 */
export interface CreateBloodPressureInput extends CreateVitalInputBase {
  systolic: number; // required
  diastolic: number; // required
}

/** Full-replace body for PUT /observation/bloodpressure/:id. */
export type UpdateBloodPressureInput = CreateBloodPressureInput;

/** Partial update body for PATCH /observation/bloodpressure/:id. */
export interface PatchBloodPressureInput {
  systolic?: number;
  diastolic?: number;
  effectiveDateTime?: string;
}

// The three single-value vitals share an identical body shape, so their input
// types are aliases rather than three copies of the same five fields. They are
// still named per vital so each route's validators and handlers read
// unambiguously, and so any one of them can diverge later without touching
// the others.

/** Request body for POST /observation/heartrate. */
export type CreateHeartRateInput = CreateSingleValueVitalInput;
/** Full-replace body for PUT /observation/heartrate/:id. */
export type UpdateHeartRateInput = CreateSingleValueVitalInput;
/** Partial update body for PATCH /observation/heartrate/:id. */
export type PatchHeartRateInput = PatchSingleValueVitalInput;

/** Request body for POST /observation/temperature. */
export type CreateTemperatureInput = CreateSingleValueVitalInput;
/** Full-replace body for PUT /observation/temperature/:id. */
export type UpdateTemperatureInput = CreateSingleValueVitalInput;
/** Partial update body for PATCH /observation/temperature/:id. */
export type PatchTemperatureInput = PatchSingleValueVitalInput;

/** Request body for POST /observation/bloodglucose. */
export type CreateBloodGlucoseInput = CreateSingleValueVitalInput;
/** Full-replace body for PUT /observation/bloodglucose/:id. */
export type UpdateBloodGlucoseInput = CreateSingleValueVitalInput;
/** Partial update body for PATCH /observation/bloodglucose/:id. */
export type PatchBloodGlucoseInput = PatchSingleValueVitalInput;
