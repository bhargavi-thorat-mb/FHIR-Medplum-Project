import type { DocumentReference } from "@medplum/fhirtypes";

// DocumentReference.status is required in FHIR, so the union is used directly
export type DocumentReferenceStatus = DocumentReference["status"];

// LOINC - the standard code system for DocumentReference.type
export const LOINC_SYSTEM = "http://loinc.org";

/**
 * Friendly document type names accepted from clients.
 * Clients never send raw FHIR CodeableConcepts - the service maps these
 * to the correct LOINC code/display pair.
 */
export type DocumentTypeKey =
  | "progress-note"
  | "discharge-summary"
  | "consult-note"
  | "history-and-physical"
  | "lab-report"
  | "imaging-report"
  | "procedure-note"
  | "referral-note"
  | "episode-summary";

/** friendly name -> LOINC code + official display */
export const DOCUMENT_TYPE_MAP: Record<
  DocumentTypeKey,
  { code: string; display: string }
> = {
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
};

/**
 * Request body for POST /document-references.
 * The file arrives as base64 in JSON rather than multipart/form-data, which
 * keeps the service dependency-free at the cost of ~33% payload inflation.
 */
export interface CreateDocumentReferenceInput {
  patientId: string; // required, becomes subject: Patient/{id}
  encounterId: string; // required, becomes context.encounter[0]
  title: string; // required, becomes attachment.title
  type: DocumentTypeKey; // required, mapped to a LOINC CodeableConcept
  contentType: string; // required, e.g. "application/pdf"
  fileBase64: string; // required, base64-encoded file bytes
}

/**
 * Sanitized query params for GET /document-references.
 * `encounter` is the FHIR search param backing DocumentReference.context.encounter.
 */
export interface DocumentReferenceSearchQuery {
  encounter?: string; // Encounter id, or a full "Encounter/{id}" reference
  patient?: string; // Patient id, or a full "Patient/{id}" reference
  _count?: number; // page size
  _offset?: number; // records to skip
}
