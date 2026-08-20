import type { Practitioner } from "@medplum/fhirtypes";

// Reuse the exact FHIR R4 administrative-gender union instead of a loose string
// (identical to Patient's - confirmed against fhirtypes)
export type PractitionerGender = NonNullable<Practitioner["gender"]>;

// Canonical US NPI identifier system. Not exported by @medplum/core, so inlined.
export const NPI_SYSTEM = "http://hl7.org/fhir/sid/us-npi";

// NUCC provider taxonomy, the standard code system for practitioner specialties
export const NUCC_SYSTEM = "http://nucc.org/provider-taxonomy";

/**
 * Address details accepted from the client.
 * Flat shape that maps onto a single FHIR Address entry.
 */
export interface PractitionerAddressInput {
  line?: string[];
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

/**
 * A degree/certification accepted from the client.
 * Maps onto one FHIR PractitionerQualification, whose `code` is required.
 */
export interface PractitionerQualificationInput {
  code: string; // required, NUCC taxonomy code e.g. "207Q00000X"
  display?: string; // human label e.g. "Family Medicine"
  issuer?: string; // free text - becomes Reference.display only
}

/**
 * Request body for POST /practitioners.
 * Deliberately NOT a raw FHIR Practitioner - clients send this friendly flat
 * shape and the service maps it to a typed FHIR R4 Practitioner resource.
 */
export interface CreatePractitionerInput {
  firstName: string; // required
  lastName: string; // required
  npi?: string; // 10 digits
  prefix?: string; // e.g. "Dr."
  birthDate?: string; // optional (unlike Patient), YYYY-MM-DD
  gender?: PractitionerGender;
  email?: string;
  phone?: string;
  address?: PractitionerAddressInput;
  qualification?: PractitionerQualificationInput[];
}

/**
 * Sanitized query params for GET /practitioners.
 * No `birthdate` - Practitioner has no such FHIR search parameter.
 */
export interface PractitionerSearchQuery {
  name?: string; // matches family or given name
  identifier?: string; // NPI value, or full "system|value" token
  _count?: number; // page size
  _offset?: number; // records to skip
}
