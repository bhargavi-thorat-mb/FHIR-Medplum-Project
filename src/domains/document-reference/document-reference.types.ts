import type { DocumentReference } from "@medplum/fhirtypes";
import type { DocumentTypeKey } from "../../constants/mappings";

// DocumentReference.status is required in FHIR, so the union is used directly
export type DocumentReferenceStatus = DocumentReference["status"];

// The type mapping and its key union live in constants/mappings.ts;
// re-exported so the domain's public surface is unchanged.
export type { DocumentTypeKey } from "../../constants/mappings";

// DocumentReference.docStatus is optional in FHIR, so the union includes undefined
export type DocumentReferenceDocStatus = DocumentReference["docStatus"];

/**
 * The metadata fields a client can set on a DocumentReference, independent of
 * the file bytes. Shared by POST (which adds the file) and PUT (which does not).
 */
export interface DocumentReferenceMetadataInput {
  patientId: string; // required, becomes subject: Patient/{id}
  encounterId: string; // required, becomes context.encounter[0]
  title: string; // required, becomes attachment.title AND description
  type: DocumentTypeKey; // required, mapped to a LOINC CodeableConcept
  contentType: string; // required, e.g. "application/pdf"
}

/**
 * Request body for POST /document-references.
 * The file arrives as base64 in JSON rather than multipart/form-data, which
 * keeps the service dependency-free at the cost of ~33% payload inflation.
 */
export interface CreateDocumentReferenceInput
  extends DocumentReferenceMetadataInput {
  fileBase64: string; // required, base64-encoded file bytes
}

/**
 * Request body for PUT /document-references/:id - a metadata-only replace.
 *
 * Deliberately carries no fileBase64: re-uploading would mint a second Binary
 * and orphan the first, since nothing deletes the old one and its bytes stay
 * fetchable by id. The stored attachment (url, size, creation) is carried over
 * from the existing resource. Genuinely replacing a document's bytes is a
 * supersede in FHIR (old -> status "superseded" plus relatesTo "replaces"),
 * which is a different operation than this one.
 */
export type UpdateDocumentReferenceInput = DocumentReferenceMetadataInput;

/**
 * Request body for PATCH /document-references/:id - a flat partial update.
 *
 * Flat rather than raw RFC6902 ops so FHIR shape stays inside the service
 * layer, matching create and search, and so clients cannot write arbitrary
 * paths into the resource. Every field here is pure metadata: none of them can
 * contradict the bytes stored in the Binary. `contentType` is deliberately
 * absent for that reason - patching it would make the download route advertise
 * a type the actual file does not have.
 */
export interface PatchDocumentReferenceInput {
  title?: string; // patches attachment.title and description together
  status?: DocumentReferenceStatus; // current | superseded | entered-in-error
  docStatus?: DocumentReferenceDocStatus; // preliminary | final | amended | entered-in-error
  type?: DocumentTypeKey; // re-coded through DOCUMENT_TYPE_MAP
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
