// Type-only imports so @medplum/core is never required ahead of the
// WebSocket polyfill in medplum.service.ts
import type { WithId } from "@medplum/core";
import type { Attachment, DocumentReference } from "@medplum/fhirtypes";
import { Service } from "typedi";
import { MedplumService } from "../../services/medplum.service";
import {
  applyPaginationParams,
  isFhirDateTime,
  isNonEmptyString,
  readSingleParam,
  toReference,
  validatePaginationParams,
} from "../../utils/validation";
import { LOINC_SYSTEM } from "../../constants/fhir-systems";
import {
  DOCUMENT_TYPE_MAP,
  type DocumentTypeKey,
} from "../../constants/mappings";
import type {
  CreateDocumentReferenceInput,
  DocumentReferenceSearchQuery,
} from "./document-reference.types";

// Friendly type names we accept, derived from the map so the two can't drift
const ALLOWED_TYPES = Object.keys(DOCUMENT_TYPE_MAP) as DocumentTypeKey[];

// Standard base64 alphabet with optional padding
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** True when the string decodes cleanly as base64 and is not empty. */
const isValidBase64 = (value: string): boolean => {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length % 4 !== 0) {
    return false;
  }
  if (!BASE64.test(trimmed)) {
    return false;
  }
  // Round-trip: Buffer silently drops invalid characters, so compare back
  return Buffer.from(trimmed, "base64").toString("base64") === trimmed;
};

/**
 * Strips an optional data URI prefix, e.g. "data:application/pdf;base64,JVBER..."
 * so clients can paste either form.
 */
const stripDataUri = (value: string): string => {
  const match = /^data:[^;,]*(;base64)?,/.exec(value.trim());
  return match ? value.trim().slice(match[0].length) : value.trim();
};

/**
 * Validates the raw POST /document-references body before any Medplum call.
 * Reference ids are checked for shape only - whether they resolve is left
 * to Medplum, surfacing through toHttpError.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateCreateDocumentReferenceInput = (
  body: unknown
): string[] => {
  const errors: string[] = [];

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return ["Request body must be a JSON object"];
  }

  const input = body as Record<string, unknown>;

  // Required reference ids and free-text fields
  for (const field of [
    "patientId",
    "encounterId",
    "title",
    "contentType",
  ] as const) {
    if (!isNonEmptyString(input[field])) {
      errors.push(`${field} is required and must be a non-empty string`);
    }
  }

  // type - required, accepted as a friendly name
  if (!isNonEmptyString(input.type)) {
    errors.push("type is required and must be a non-empty string");
  } else if (!ALLOWED_TYPES.includes(input.type as DocumentTypeKey)) {
    errors.push(`type must be one of: ${ALLOWED_TYPES.join(", ")}`);
  }

  // fileBase64 - required, must actually decode
  if (!isNonEmptyString(input.fileBase64)) {
    errors.push("fileBase64 is required and must be a non-empty string");
  } else if (!isValidBase64(stripDataUri(input.fileBase64))) {
    errors.push("fileBase64 must be valid base64-encoded content");
  }

  return errors;
};

/**
 * Decodes the base64 payload into raw file bytes.
 * @param input - A body that has passed validateCreateDocumentReferenceInput.
 * @returns The decoded file bytes.
 */
export const decodeFile = (input: CreateDocumentReferenceInput): Buffer => {
  return Buffer.from(stripDataUri(input.fileBase64), "base64");
};

/**
 * Maps the validated input onto a typed FHIR R4 DocumentReference.
 * @param input - A validated create body.
 * @param binaryId - The id of the Binary created for this file.
 * @param size - Byte length of the decoded file.
 * @returns A FHIR R4 DocumentReference ready to be created in Medplum.
 */
export const buildDocumentReferenceResource = (
  input: CreateDocumentReferenceInput,
  binaryId: string,
  size: number
): DocumentReference => {
  const documentType = DOCUMENT_TYPE_MAP[input.type];

  // The attachment points at the Binary rather than inlining the bytes again
  const attachment: Attachment = {
    contentType: input.contentType.trim(),
    url: `Binary/${binaryId}`,
    title: input.title.trim(),
    size,
    creation: new Date().toISOString(),
  };

  return {
    resourceType: "DocumentReference",
    status: "current",
    // type is a CodeableConcept here, unlike Encounter.class which is a Coding
    type: {
      coding: [
        {
          system: LOINC_SYSTEM,
          code: documentType.code,
          display: documentType.display,
        },
      ],
      text: documentType.display,
    },
    subject: { reference: `Patient/${input.patientId.trim()}` },
    date: new Date().toISOString(),
    description: input.title.trim(),
    content: [{ attachment }],
    // context.encounter is an array of references
    context: {
      encounter: [{ reference: `Encounter/${input.encounterId.trim()}` }],
    },
  };
};

/**
 * Validates the raw GET /document-references query string.
 * @param query - req.query, whose values may be strings, arrays, or undefined.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateDocumentReferenceSearchQuery = (
  query: unknown
): string[] => {
  const errors: string[] = [];

  if (typeof query !== "object" || query === null) {
    return ["Query string could not be parsed"];
  }

  const input = query as Record<string, unknown>;

  // Reference filters must each be a single non-blank value
  for (const field of ["encounter", "patient"] as const) {
    const value = readSingleParam(input[field]);
    if (value !== undefined && value.trim().length === 0) {
      errors.push(`${field} must be a single non-empty value when provided`);
    }
  }

  // Date bounds - FHIR dateTime, so a date or a full timestamp
  const startDate = readSingleParam(input.startDate);
  const endDate = readSingleParam(input.endDate);
  for (const [field, value] of [
    ["startDate", startDate],
    ["endDate", endDate],
  ] as const) {
    if (value === undefined) {
      continue;
    }
    if (value.trim().length === 0) {
      errors.push(`${field} must be a single non-empty value when provided`);
    } else if (!isFhirDateTime(value.trim())) {
      errors.push(
        `${field} must be a valid date (YYYY-MM-DD) or dateTime (YYYY-MM-DDThh:mm:ssZ)`
      );
    }
  }

  // A range cannot end before it starts - same check as the Encounter search
  if (
    startDate !== undefined &&
    endDate !== undefined &&
    isFhirDateTime(startDate.trim()) &&
    isFhirDateTime(endDate.trim()) &&
    new Date(endDate.trim()) < new Date(startDate.trim())
  ) {
    errors.push("endDate cannot be before startDate");
  }

  // _count / _offset are validated identically across every list endpoint
  errors.push(...validatePaginationParams(input));

  return errors;
};

/**
 * Converts a validated query string into typed, sanitized search params.
 * @param query - A query object that has passed validation.
 * @returns Search params safe to hand to medplum.service.
 */
export const buildDocumentReferenceSearchQuery = (
  query: unknown
): DocumentReferenceSearchQuery => {
  const input = (query ?? {}) as Record<string, unknown>;
  const params: DocumentReferenceSearchQuery = {};

  // Accept a bare id or a full reference for convenience
  const encounter = readSingleParam(input.encounter);
  if (encounter !== undefined) {
    params.encounter = toReference(encounter, "Encounter");
  }

  const patient = readSingleParam(input.patient);
  if (patient !== undefined) {
    params.patient = toReference(patient, "Patient");
  }

  const startDate = readSingleParam(input.startDate);
  if (startDate !== undefined) {
    params.startDate = startDate.trim();
  }

  const endDate = readSingleParam(input.endDate);
  if (endDate !== undefined) {
    params.endDate = endDate.trim();
  }

  // Always send a bounded page size so an empty query can't fetch everything
  applyPaginationParams(input, params);

  return params;
};

/**
 * Resolves a stored attachment url to a stable "Binary/{id}" reference.
 *
 * Medplum rewrites the url we submit into a presigned storage link that
 * expires after one hour, so replaying the stored value would fail for any
 * document older than that. The binary id is recoverable from the path, and
 * the SDK re-signs "Binary/{id}" on every request.
 * @param url - The attachment url as stored on the resource.
 * @returns A "Binary/{id}" reference, or the original url if none can be found.
 */
export const toBinaryReference = (url: string): string => {
  if (url.startsWith("Binary/")) {
    return url;
  }

  // Presigned form: .../storage/{binaryId}/{versionId}?Expires=...
  // Canonical form: .../fhir/R4/Binary/{binaryId}
  const match = /\/(?:storage|Binary)\/([A-Za-z0-9-]+)/.exec(url);
  return match ? `Binary/${match[1]}` : url;
};

/**
 * DocumentReference orchestration: validate-and-build above, Medplum calls
 * in here.
 *
 * Only the four methods that reach Medplum live on the class - the builders,
 * validators, decodeFile and toBinaryReference above stay plain functions
 * because they are pure, need no collaborators, and are imported directly by
 * the routes and by tests.
 */
@Service()
export class DocumentReferenceService {
  constructor(private readonly medplumService: MedplumService) {}

  /**
   * Uploads the file as a Binary, then creates the DocumentReference that
   * points at it. Two Medplum calls - the Binary must exist first so its id
   * can be embedded in the attachment url.
   * @param input - A validated create-document-reference body.
   * @returns The created DocumentReference plus the linked Binary id.
   */
  async createDocumentReference(input: CreateDocumentReferenceInput): Promise<{
    documentReference: WithId<DocumentReference>;
    binaryId: string;
  }> {
    const fileBuffer = decodeFile(input);

    // Step 1 - upload the raw bytes
    const binary = await this.medplumService.createBinary(
      fileBuffer,
      input.contentType.trim(),
      input.title.trim()
    );

    // Step 2 - create the DocumentReference referencing that Binary
    const documentReference = await this.medplumService.createDocumentReference(
      buildDocumentReferenceResource(input, binary.id, fileBuffer.length)
    );

    return { documentReference, binaryId: binary.id };
  }

  /**
   * Retrieves a DocumentReference by its Medplum id.
   * @param id - The Medplum-assigned DocumentReference id.
   * @returns The matching DocumentReference resource.
   */
  async getDocumentReferenceById(
    id: string
  ): Promise<WithId<DocumentReference>> {
    return await this.medplumService.getDocumentReference(id);
  }

  /**
   * Searches DocumentReferences, applying validation-safe defaults.
   * @param query - The raw req.query object.
   * @returns The page of matches, with the raw Bundle on `.bundle`.
   */
  async getAllDocumentReferences(query: unknown) {
    return await this.medplumService.searchDocumentReferences(
      buildDocumentReferenceSearchQuery(query)
    );
  }

  /**
   * Resolves a DocumentReference's first attachment and downloads its bytes.
   * @param id - The DocumentReference id.
   * @returns The file bytes, MIME type, and filename for the HTTP response.
   * @throws Error when the document has no downloadable attachment url.
   */
  async downloadDocumentFile(
    id: string
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    const documentReference = await this.medplumService.getDocumentReference(
      id
    );
    const attachment = documentReference.content?.[0]?.attachment;

    if (!attachment?.url) {
      throw new Error("DocumentReference has no downloadable attachment url");
    }

    // Always re-resolve rather than replaying a possibly-expired presigned url
    const { buffer, contentType } = await this.medplumService.downloadBinary(
      toBinaryReference(attachment.url)
    );

    return {
      buffer,
      // Prefer what the resource recorded; fall back to what Medplum served
      contentType:
        attachment.contentType ?? contentType ?? "application/octet-stream",
      filename: attachment.title ?? `document-${id}`,
    };
  }
}
