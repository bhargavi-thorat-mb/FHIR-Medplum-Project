/**
 * Friendly-name -> FHIR code mappings.
 *
 * Clients send the friendly key (e.g. "ambulatory", "lab-report") and the
 * service maps it to the coded value. The key union is derived from each map
 * so the accepted values and the mapping can never drift apart, and so this
 * module stays free of any dependency on domains/.
 */

/** friendly name -> HL7 v3 ActCode code + official display (Encounter.class) */
export const ENCOUNTER_CLASS_MAP = {
  ambulatory: { code: "AMB", display: "ambulatory" },
  emergency: { code: "EMER", display: "emergency" },
  inpatient: { code: "IMP", display: "inpatient encounter" },
  observation: { code: "OBSENC", display: "observation encounter" },
  "short-stay": { code: "SS", display: "short stay" },
  "home-health": { code: "HH", display: "home health" },
  virtual: { code: "VR", display: "virtual" },
  field: { code: "FLD", display: "field" },
  "pre-admission": { code: "PRENC", display: "pre-admission" },
} as const;

export type EncounterClassKey = keyof typeof ENCOUNTER_CLASS_MAP;

/** friendly name -> LOINC code + official display (DocumentReference.type) */
export const DOCUMENT_TYPE_MAP = {
  "progress-note": { code: "11506-3", display: "Progress note" },
  "discharge-summary": { code: "18842-5", display: "Discharge summary" },
  "consult-note": { code: "11488-4", display: "Consultation note" },
  "history-and-physical": {
    code: "34117-2",
    display: "History and physical note",
  },
  "lab-report": { code: "11502-2", display: "Laboratory report" },
  "imaging-report": { code: "18748-4", display: "Diagnostic imaging study" },
  "procedure-note": { code: "28570-0", display: "Procedure note" },
  "referral-note": { code: "57133-1", display: "Referral note" },
  "episode-summary": { code: "34133-9", display: "Summary of episode note" },
} as const;

export type DocumentTypeKey = keyof typeof DOCUMENT_TYPE_MAP;

/**
 * LOINC code + UCUM unit per vital sign (Observation.code, valueQuantity).
 *
 * Unlike the two maps above, nothing here is keyed by a client-supplied value:
 * the route segment alone selects a vital, so no request body ever names a
 * code or a unit. Each const is read by exactly one build<Vital>Resource
 * function and by that vital's search, which is what stops one vital's
 * endpoint from ever returning another's readings.
 */

/** Observation.category shared by every vital this API writes */
export const VITAL_SIGNS_CATEGORY = {
  code: "vital-signs",
  display: "Vital Signs",
} as const;

/** Blood pressure is a panel: a coded parent with two components, no top-level value */
export const BLOOD_PRESSURE_PANEL = {
  code: "85354-9",
  display: "Blood pressure panel",
} as const;

/** The two readings carried in Observation.component, in this order */
export const BLOOD_PRESSURE_COMPONENTS = {
  systolic: {
    code: "8480-6",
    display: "Systolic blood pressure",
    unitCode: "mm[Hg]",
    unitDisplay: "mmHg",
  },
  diastolic: {
    code: "8462-4",
    display: "Diastolic blood pressure",
    unitCode: "mm[Hg]",
    unitDisplay: "mmHg",
  },
} as const;

export type BloodPressureComponentKey = keyof typeof BLOOD_PRESSURE_COMPONENTS;

/** Single-value vital: the reading sits directly on Observation.valueQuantity */
export const HEART_RATE = {
  code: "8867-4",
  display: "Heart rate",
  unitCode: "/min",
  unitDisplay: "beats/minute",
} as const;

/** Single-value vital, degrees Celsius */
export const BODY_TEMPERATURE = {
  code: "8310-5",
  display: "Body temperature",
  unitCode: "Cel",
  unitDisplay: "°C",
} as const;

/** Single-value vital, mass/volume in blood */
export const BLOOD_GLUCOSE = {
  code: "2339-0",
  display: "Glucose [Mass/volume] in Blood",
  unitCode: "mg/dL",
  unitDisplay: "mg/dL",
} as const;
