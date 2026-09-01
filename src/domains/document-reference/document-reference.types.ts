import type { DocumentReference } from "@medplum/fhirtypes";
import type { DocumentTypeKey } from "../../constants/mappings";

// DocumentReference.status is required in FHIR, so the union is used directly
export type DocumentReferenceStatus = DocumentReference["status"];

// The type mapping and its key union live in constants/mappings.ts;
// re-exported so the domain's public surface is unchanged.
export type { DocumentTypeKey } from "../../constants/mappings";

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
  startDate?: string; // inclusive lower bound on DocumentReference.date
  endDate?: string; // inclusive upper bound on DocumentReference.date
  _count?: number; // page size
  _offset?: number; // records to skip
}
