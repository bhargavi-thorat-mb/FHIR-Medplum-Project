import WebSocket from "ws";
// MedplumClient expects a browser WebSocket - must stay above the @medplum/core import
(global as any).WebSocket = WebSocket;

import {
  MedplumClient,
  OperationOutcomeError,
  ResourceArray,
  WithId,
  getStatus,
  normalizeErrorString,
} from "@medplum/core";
import {
  Binary,
  DocumentReference,
  Encounter,
  Patient,
  Practitioner,
} from "@medplum/fhirtypes";

// Single shared client. Passing clientId/clientSecret here lets the SDK
// re-login automatically when the access token expires.
const medplum = new MedplumClient({
  baseUrl: process.env.MEDPLUM_BASE_URL,
  clientId: process.env.MEDPLUM_CLIENT_ID,
  clientSecret: process.env.MEDPLUM_CLIENT_SECRET,
});

/**
 * FHIR search params accepted by searchPatients.
 * Kept here (not imported from domains/) so this service stays the lower layer.
 */
export interface PatientSearchParams {
  name?: string;
  birthdate?: string;
  _count?: number;
  _offset?: number;
}

/**
 * FHIR search params accepted by searchPractitioners.
 * No `birthdate` - Practitioner has no such FHIR search parameter.
 */
export interface PractitionerSearchParams {
  name?: string;
  identifier?: string;
  _count?: number;
  _offset?: number;
}

/**
 * FHIR search params accepted by searchDocumentReferences.
 * `encounter` and `patient` are reference params, so values may be a bare id
 * or a full "ResourceType/{id}" reference.
 */
export interface DocumentReferenceSearchParams {
  encounter?: string;
  patient?: string;
  _count?: number;
  _offset?: number;
}

/**
 * Translates a thrown error into an HTTP status + client-safe message.
 * Medplum surfaces API failures as OperationOutcomeError, which carries the
 * real status (404, 401, ...) inside its outcome. Lives here so that
 * @medplum/core is only ever imported below the WebSocket polyfill above.
 * @param error - The caught error.
 * @returns The status code and message to respond with.
 */
export const toHttpError = (
  error: unknown
): { status: number; message: string } => {
  if (error instanceof OperationOutcomeError) {
    const status = getStatus(error.outcome);
    // getStatus falls back to 400/500 - never reply 2xx from a catch block
    return {
      status: status >= 400 ? status : 500,
      message: normalizeErrorString(error),
    };
  }

  return { status: 500, message: normalizeErrorString(error) };
};

/**
 * Authenticates against Medplum using the client credentials flow.
 * No-op when a valid token is already held, so we don't hit the token
 * endpoint on every single API call.
 */
export const login = async (): Promise<void> => {
  if (medplum.isAuthenticated()) {
    return;
  }

  await medplum.startClientLogin(
    process.env.MEDPLUM_CLIENT_ID!,
    process.env.MEDPLUM_CLIENT_SECRET!
  );
};

/**
 * Creates a Patient resource in Medplum.
 * @param patient - An already-built, typed FHIR R4 Patient resource.
 * @returns The stored resource, including its Medplum-assigned id.
 */
export const createPatient = async (
  patient: Patient
): Promise<WithId<Patient>> => {
  await login();
  return await medplum.createResource<Patient>(patient);
};

/**
 * Reads a single Patient resource by id.
 * @param id - The Medplum-assigned Patient id.
 * @returns The matching Patient resource.
 * @throws OperationOutcomeError when the id does not exist (404) or access is denied.
 */
export const getPatient = async (id: string): Promise<WithId<Patient>> => {
  await login();
  return await medplum.readResource("Patient", id);
};

/**
 * Searches Patient resources. Same auth guard as createPatient/getPatient.
 * searchResources already flattens Bundle.entry into a plain array and
 * attaches the raw Bundle as `.bundle`, so no manual unwrapping is needed.
 * @param params - Sanitized search params; omitted keys are not sent to Medplum.
 * @returns Patients for the requested page, with `.bundle.total` populated.
 */
export const searchPatients = async (
  params: PatientSearchParams
): Promise<ResourceArray<WithId<Patient>>> => {
  await login();

  // _total=accurate so the Bundle carries a real total - Medplum omits
  // Bundle.total entirely unless _total is explicitly requested.
  const query: Record<string, string> = { _total: "accurate" };

  if (params.name !== undefined) {
    query.name = params.name;
  }
  if (params.birthdate !== undefined) {
    query.birthdate = params.birthdate;
  }
  if (params._count !== undefined) {
    query._count = String(params._count);
  }
  if (params._offset !== undefined) {
    query._offset = String(params._offset);
  }

  return await medplum.searchResources("Patient", query);
};

/**
 * Creates a Practitioner resource in Medplum.
 * @param practitioner - An already-built, typed FHIR R4 Practitioner resource.
 * @returns The stored resource, including its Medplum-assigned id.
 */
export const createPractitioner = async (
  practitioner: Practitioner
): Promise<WithId<Practitioner>> => {
  await login();
  return await medplum.createResource<Practitioner>(practitioner);
};

/**
 * Reads a single Practitioner resource by id.
 * @param id - The Medplum-assigned Practitioner id.
 * @returns The matching Practitioner resource.
 * @throws OperationOutcomeError when the id does not exist (404) or access is denied.
 */
export const getPractitioner = async (
  id: string
): Promise<WithId<Practitioner>> => {
  await login();
  return await medplum.readResource("Practitioner", id);
};

/**
 * Searches Practitioner resources. Same auth guard as the Patient equivalents.
 * @param params - Sanitized search params; omitted keys are not sent to Medplum.
 * @returns Practitioners for the requested page, with `.bundle.total` populated.
 */
export const searchPractitioners = async (
  params: PractitionerSearchParams
): Promise<ResourceArray<WithId<Practitioner>>> => {
  await login();

  // _total=accurate so the Bundle carries a real total - Medplum omits
  // Bundle.total entirely unless _total is explicitly requested.
  const query: Record<string, string> = { _total: "accurate" };

  if (params.name !== undefined) {
    query.name = params.name;
  }
  if (params.identifier !== undefined) {
    query.identifier = params.identifier;
  }
  if (params._count !== undefined) {
    query._count = String(params._count);
  }
  if (params._offset !== undefined) {
    query._offset = String(params._offset);
  }

  return await medplum.searchResources("Practitioner", query);
};

/**
 * Creates an Encounter resource in Medplum.
 * @param encounter - An already-built, typed FHIR R4 Encounter resource.
 * @returns The stored resource, including its Medplum-assigned id.
 * @throws OperationOutcomeError when subject/participant references do not resolve.
 */
export const createEncounter = async (
  encounter: Encounter
): Promise<WithId<Encounter>> => {
  await login();
  return await medplum.createResource<Encounter>(encounter);
};

/**
 * Reads a single Encounter resource by id.
 * @param id - The Medplum-assigned Encounter id.
 * @returns The matching Encounter resource.
 * @throws OperationOutcomeError when the id does not exist (404) or access is denied.
 */
export const getEncounter = async (
  id: string
): Promise<WithId<Encounter>> => {
  await login();
  return await medplum.readResource("Encounter", id);
};

/**
 * Uploads raw file bytes as a Binary resource.
 * Node Buffers are Uint8Array subclasses, so they satisfy BinarySource directly.
 * @param data - The file bytes.
 * @param contentType - The file's MIME type, stored on the Binary.
 * @param filename - Optional original filename.
 * @returns The stored Binary, including its Medplum-assigned id.
 */
export const createBinary = async (
  data: Buffer,
  contentType: string,
  filename?: string
): Promise<WithId<Binary>> => {
  await login();
  return await medplum.createBinary({ data, contentType, filename });
};

/**
 * Creates a DocumentReference resource in Medplum.
 * @param documentReference - An already-built, typed FHIR R4 DocumentReference.
 * @returns The stored resource, including its Medplum-assigned id.
 */
export const createDocumentReference = async (
  documentReference: DocumentReference
): Promise<WithId<DocumentReference>> => {
  await login();
  return await medplum.createResource<DocumentReference>(documentReference);
};

/**
 * Reads a single DocumentReference resource by id.
 * @param id - The Medplum-assigned DocumentReference id.
 * @returns The matching DocumentReference resource.
 * @throws OperationOutcomeError when the id does not exist (404).
 */
export const getDocumentReference = async (
  id: string
): Promise<WithId<DocumentReference>> => {
  await login();
  return await medplum.readResource("DocumentReference", id);
};

/**
 * Searches DocumentReference resources. Same auth guard as every other resource.
 * @param params - Sanitized search params; omitted keys are not sent to Medplum.
 * @returns DocumentReferences for the requested page, with `.bundle.total` populated.
 */
export const searchDocumentReferences = async (
  params: DocumentReferenceSearchParams
): Promise<ResourceArray<WithId<DocumentReference>>> => {
  await login();

  // _total=accurate so the Bundle carries a real total - Medplum omits
  // Bundle.total entirely unless _total is explicitly requested.
  const query: Record<string, string> = { _total: "accurate" };

  if (params.encounter !== undefined) {
    query.encounter = params.encounter;
  }
  if (params.patient !== undefined) {
    query.patient = params.patient;
  }
  if (params._count !== undefined) {
    query._count = String(params._count);
  }
  if (params._offset !== undefined) {
    query._offset = String(params._offset);
  }

  return await medplum.searchResources("DocumentReference", query);
};

/**
 * Downloads the raw bytes behind a Binary reference.
 * medplum.downloadResponse accepts the "Binary/{id}" form directly.
 * @param url - The attachment url, e.g. "Binary/{id}".
 * @returns The file bytes plus the Content-Type reported by Medplum.
 */
export const downloadBinary = async (
  url: string
): Promise<{ buffer: Buffer; contentType: string | null }> => {
  await login();

  const response = await medplum.downloadResponse(url);
  const arrayBuffer = await response.arrayBuffer();

  return {
    buffer: Buffer.from(arrayBuffer),
    contentType: response.headers.get("content-type"),
  };
};
