import type { Patient } from "@medplum/fhirtypes";

// Reuse the exact FHIR R4 administrative-gender union instead of a loose string
export type PatientGender = NonNullable<Patient["gender"]>;

/**
 * Address details accepted from the client.
 * Flat shape that maps onto a single FHIR Address entry.
 */
export interface CreatePatientAddressInput {
  line?: string[];
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

/**
 * Request body for POST /patients.
 * Deliberately NOT a raw FHIR Patient - clients send this friendly flat shape
 * and the service maps it to a typed FHIR R4 Patient resource.
 */
export interface CreatePatientInput {
  firstName: string; // required
  lastName: string; // required
  birthDate: string; // required, YYYY-MM-DD
  gender?: PatientGender;
  email?: string;
  phone?: string;
  address?: CreatePatientAddressInput;
}

/**
 * Sanitized query params for GET /patients.
 * All optional - an empty object returns the first page of all patients.
 */
export interface PatientSearchQuery {
  name?: string; // matches family or given name
  birthdate?: string; // YYYY-MM-DD, optionally FHIR-prefixed (e.g. ge1990-01-01)
  _count?: number; // page size
  _offset?: number; // records to skip
}
