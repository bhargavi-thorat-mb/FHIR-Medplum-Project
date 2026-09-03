/**
 * Canonical FHIR code system URIs.
 * None of these are exported by @medplum/core, so they are defined here
 * once rather than inline in each domain's types file.
 */

/** US National Provider Identifier - Practitioner.identifier */
export const NPI_SYSTEM = "http://hl7.org/fhir/sid/us-npi";

/** NUCC provider taxonomy - Practitioner.qualification.code */
export const NUCC_SYSTEM = "http://nucc.org/provider-taxonomy";

/** HL7 v3 ActCode - Encounter.class */
export const ACT_CODE_SYSTEM =
  "http://terminology.hl7.org/CodeSystem/v3-ActCode";

/** LOINC - DocumentReference.type, Observation.code */
export const LOINC_SYSTEM = "http://loinc.org";

/** UCUM - the unit system on every Quantity this API writes */
export const UCUM_SYSTEM = "http://unitsofmeasure.org";

/** HL7 observation-category - Observation.category */
export const OBSERVATION_CATEGORY_SYSTEM =
  "http://terminology.hl7.org/CodeSystem/observation-category";
