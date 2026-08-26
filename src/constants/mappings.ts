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
