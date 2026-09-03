import WebSocket from "ws";
// MedplumClient expects a browser WebSocket - must stay above the @medplum/core import
(global as any).WebSocket = WebSocket;

import {
  MedplumClient,
  OperationOutcomeError,
  PatchOperation,
  ResourceArray,
  WithId,
  getStatus,
  normalizeErrorString,
} from "@medplum/core";
import {
  Binary,
  DocumentReference,
  Encounter,
  Observation,
  Patient,
  Practitioner,
} from "@medplum/fhirtypes";
import { Service } from "typedi";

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
 * FHIR search params accepted by searchEncounters.
 * `patient` is our field name; it maps onto FHIR's `subject` search parameter.
 * `startDate`/`endDate` become a repeated `date` param with ge/le prefixes.
 */
export interface EncounterSearchParams {
  patient?: string;
  startDate?: string;
  endDate?: string;
  _count?: number;
  _offset?: number;
}

/**
 * FHIR search params accepted by searchDocumentReferences.
 * `encounter` and `patient` are reference params, so values may be a bare id
 * or a full "ResourceType/{id}" reference.
 * `startDate`/`endDate` become a repeated `date` param with ge/le prefixes,
 * matching EncounterSearchParams.
 */
export interface DocumentReferenceSearchParams {
  encounter?: string;
  patient?: string;
  startDate?: string;
  endDate?: string;
  _count?: number;
  _offset?: number;
}

/**
 * FHIR search params accepted by searchObservations.
 *
 * `code` is required, not optional: every caller is one vital's endpoint, and
 * without a code filter /observation/heartrate would happily return
 * temperatures. Making it mandatory here means the type system enforces the
 * isolation rather than each caller remembering to.
 * `startDate`/`endDate` become a repeated `date` param with ge/le prefixes.
 */
export interface ObservationSearchParams {
  code: string;
  patient?: string;
  encounter?: string;
  startDate?: string;
  endDate?: string;
  _count?: number;
  _offset?: number;
}

/**
 * Translates a thrown error into an HTTP status + client-safe message.
 * Medplum surfaces API failures as OperationOutcomeError, which carries the
 * real status (404, 401, ...) inside its outcome. Lives here so that
 * @medplum/core is only ever imported below the WebSocket polyfill above.
 * Deliberately outside MedplumService - it touches no client state, and
 * errorHandler calls it without resolving anything from the container.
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
 * Every call this service makes to Medplum, as a TypeDI-injectable singleton.
 *
 * @Service() registers it with the default container, so domain services take
 * it via constructor injection rather than importing loose functions. The
 * container instantiates it once, which is what keeps the client - and the
 * access token cached inside it - shared across the whole process.
 */
@Service()
export class MedplumService {
  // Single shared client. Passing clientId/clientSecret here lets the SDK
  // re-login automatically when the access token expires.
  private readonly medplum: MedplumClient;

  constructor() {
    this.medplum = new MedplumClient({
      baseUrl: process.env.MEDPLUM_BASE_URL,
      clientId: process.env.MEDPLUM_CLIENT_ID,
      clientSecret: process.env.MEDPLUM_CLIENT_SECRET,
    });
  }

  /**
   * Authenticates against Medplum using the client credentials flow.
   * No-op when a valid token is already held, so we don't hit the token
   * endpoint on every single API call.
   */
  async login(): Promise<void> {
    if (this.medplum.isAuthenticated()) {
      return;
    }

    await this.medplum.startClientLogin(
      process.env.MEDPLUM_CLIENT_ID!,
      process.env.MEDPLUM_CLIENT_SECRET!
    );
  }

  /**
   * Creates a Patient resource in Medplum.
   * @param patient - An already-built, typed FHIR R4 Patient resource.
   * @returns The stored resource, including its Medplum-assigned id.
   */
  async createPatient(patient: Patient): Promise<WithId<Patient>> {
    await this.login();
    return await this.medplum.createResource<Patient>(patient);
  }

  /**
   * Reads a single Patient resource by id.
   * @param id - The Medplum-assigned Patient id.
   * @returns The matching Patient resource.
   * @throws OperationOutcomeError when the id does not exist (404) or access is denied.
   */
  async getPatient(id: string): Promise<WithId<Patient>> {
    await this.login();
    return await this.medplum.readResource("Patient", id);
  }

  /**
   * Searches Patient resources. Same auth guard as createPatient/getPatient.
   * searchResources already flattens Bundle.entry into a plain array and
   * attaches the raw Bundle as `.bundle`, so no manual unwrapping is needed.
   * @param params - Sanitized search params; omitted keys are not sent to Medplum.
   * @returns Patients for the requested page, with `.bundle.total` populated.
   */
  async searchPatients(
    params: PatientSearchParams
  ): Promise<ResourceArray<WithId<Patient>>> {
    await this.login();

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

    return await this.medplum.searchResources("Patient", query);
  }

  /**
   * Creates a Practitioner resource in Medplum.
   * @param practitioner - An already-built, typed FHIR R4 Practitioner resource.
   * @returns The stored resource, including its Medplum-assigned id.
   */
  async createPractitioner(
    practitioner: Practitioner
  ): Promise<WithId<Practitioner>> {
    await this.login();
    return await this.medplum.createResource<Practitioner>(practitioner);
  }

  /**
   * Reads a single Practitioner resource by id.
   * @param id - The Medplum-assigned Practitioner id.
   * @returns The matching Practitioner resource.
   * @throws OperationOutcomeError when the id does not exist (404) or access is denied.
   */
  async getPractitioner(id: string): Promise<WithId<Practitioner>> {
    await this.login();
    return await this.medplum.readResource("Practitioner", id);
  }

  /**
   * Searches Practitioner resources. Same auth guard as the Patient equivalents.
   * @param params - Sanitized search params; omitted keys are not sent to Medplum.
   * @returns Practitioners for the requested page, with `.bundle.total` populated.
   */
  async searchPractitioners(
    params: PractitionerSearchParams
  ): Promise<ResourceArray<WithId<Practitioner>>> {
    await this.login();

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

    return await this.medplum.searchResources("Practitioner", query);
  }

  /**
   * Creates an Encounter resource in Medplum.
   * @param encounter - An already-built, typed FHIR R4 Encounter resource.
   * @returns The stored resource, including its Medplum-assigned id.
   * @throws OperationOutcomeError when subject/participant references do not resolve.
   */
  async createEncounter(encounter: Encounter): Promise<WithId<Encounter>> {
    await this.login();
    return await this.medplum.createResource<Encounter>(encounter);
  }

  /**
   * Reads a single Encounter resource by id.
   * @param id - The Medplum-assigned Encounter id.
   * @returns The matching Encounter resource.
   * @throws OperationOutcomeError when the id does not exist (404) or access is denied.
   */
  async getEncounter(id: string): Promise<WithId<Encounter>> {
    await this.login();
    return await this.medplum.readResource("Encounter", id);
  }

  /**
   * Searches Encounter resources. Same auth guard as every other resource.
   *
   * Unlike its siblings this builds a URLSearchParams rather than a plain
   * Record: a date range is expressed as the same key twice
   * (date=ge2024-01-01&date=le2024-12-31), which a Record cannot represent -
   * the second bound would overwrite the first. searchResources accepts
   * URLSearchParams directly via its QueryTypes union.
   * @param params - Sanitized search params; omitted keys are not sent to Medplum.
   * @returns Encounters for the requested page, with `.bundle.total` populated.
   */
  async searchEncounters(
    params: EncounterSearchParams
  ): Promise<ResourceArray<WithId<Encounter>>> {
    await this.login();

    // _total=accurate so the Bundle carries a real total - Medplum omits
    // Bundle.total entirely unless _total is explicitly requested.
    const query = new URLSearchParams({ _total: "accurate" });

    // FHIR names the patient-reference search param `subject` on Encounter
    if (params.patient !== undefined) {
      query.set("subject", params.patient);
    }
    if (params.startDate !== undefined) {
      query.append("date", `ge${params.startDate}`);
    }
    if (params.endDate !== undefined) {
      query.append("date", `le${params.endDate}`);
    }
    if (params._count !== undefined) {
      query.set("_count", String(params._count));
    }
    if (params._offset !== undefined) {
      query.set("_offset", String(params._offset));
    }

    return await this.medplum.searchResources("Encounter", query);
  }

  /**
   * Uploads raw file bytes as a Binary resource.
   * Node Buffers are Uint8Array subclasses, so they satisfy BinarySource directly.
   * @param data - The file bytes.
   * @param contentType - The file's MIME type, stored on the Binary.
   * @param filename - Optional original filename.
   * @returns The stored Binary, including its Medplum-assigned id.
   */
  async createBinary(
    data: Buffer,
    contentType: string,
    filename?: string
  ): Promise<WithId<Binary>> {
    await this.login();
    return await this.medplum.createBinary({ data, contentType, filename });
  }

  /**
   * Creates a DocumentReference resource in Medplum.
   * @param documentReference - An already-built, typed FHIR R4 DocumentReference.
   * @returns The stored resource, including its Medplum-assigned id.
   */
  async createDocumentReference(
    documentReference: DocumentReference
  ): Promise<WithId<DocumentReference>> {
    await this.login();
    return await this.medplum.createResource<DocumentReference>(
      documentReference
    );
  }

  /**
   * Reads a single DocumentReference resource by id.
   * @param id - The Medplum-assigned DocumentReference id.
   * @returns The matching DocumentReference resource.
   * @throws OperationOutcomeError when the id does not exist (404).
   */
  async getDocumentReference(id: string): Promise<WithId<DocumentReference>> {
    await this.login();
    return await this.medplum.readResource("DocumentReference", id);
  }

  /**
   * Replaces a DocumentReference wholesale.
   * The resource must already carry its id - updateResource sends a PUT to
   * "DocumentReference/{id}" and derives that path from resource.id.
   * @param documentReference - The complete replacement resource, including id.
   * @returns The stored resource at its new version.
   * @throws OperationOutcomeError when the id does not exist (404).
   */
  async updateDocumentReference(
    documentReference: WithId<DocumentReference>
  ): Promise<WithId<DocumentReference>> {
    await this.login();
    return await this.medplum.updateResource<DocumentReference>(
      documentReference
    );
  }

  /**
   * Applies RFC6902 JSON Patch operations to a DocumentReference.
   * Operations are built in the domain layer from a flat body, so no caller
   * outside this service ever hands raw paths to Medplum.
   * @param id - The Medplum-assigned DocumentReference id.
   * @param operations - The patch operations to apply, in order.
   * @returns The stored resource at its new version.
   * @throws OperationOutcomeError when the id does not exist or a path does not resolve.
   */
  async patchDocumentReference(
    id: string,
    operations: PatchOperation[]
  ): Promise<WithId<DocumentReference>> {
    await this.login();
    return await this.medplum.patchResource("DocumentReference", id, operations);
  }

  /**
   * Searches DocumentReference resources. Same auth guard as every other resource.
   * @param params - Sanitized search params; omitted keys are not sent to Medplum.
   * @returns DocumentReferences for the requested page, with `.bundle.total` populated.
   */
  async searchDocumentReferences(
    params: DocumentReferenceSearchParams
  ): Promise<ResourceArray<WithId<DocumentReference>>> {
    await this.login();

    // _total=accurate so the Bundle carries a real total - Medplum omits
    // Bundle.total entirely unless _total is explicitly requested.
    // URLSearchParams rather than a Record for the same reason as
    // searchEncounters: a date range repeats the `date` key.
    const query = new URLSearchParams({ _total: "accurate" });

    if (params.encounter !== undefined) {
      query.set("encounter", params.encounter);
    }
    if (params.patient !== undefined) {
      query.set("patient", params.patient);
    }
    if (params.startDate !== undefined) {
      query.append("date", `ge${params.startDate}`);
    }
    if (params.endDate !== undefined) {
      query.append("date", `le${params.endDate}`);
    }
    if (params._count !== undefined) {
      query.set("_count", String(params._count));
    }
    if (params._offset !== undefined) {
      query.set("_offset", String(params._offset));
    }

    return await this.medplum.searchResources("DocumentReference", query);
  }

  /**
   * Creates an Observation resource in Medplum.
   * Generic across every vital - Medplum only ever sees resourceType
   * "Observation", with the vital identified by the LOINC code already coded
   * into the resource by the domain layer.
   * @param observation - An already-built, typed FHIR R4 Observation.
   * @returns The stored resource, including its Medplum-assigned id.
   * @throws OperationOutcomeError when subject/encounter references do not resolve.
   */
  async createObservation(
    observation: Observation
  ): Promise<WithId<Observation>> {
    await this.login();
    return await this.medplum.createResource<Observation>(observation);
  }

  /**
   * Reads a single Observation resource by id.
   * Returns whatever vital that id holds - filtering to the caller's vital is
   * the domain layer's job, since a bare id carries no LOINC code.
   * @param id - The Medplum-assigned Observation id.
   * @returns The matching Observation resource.
   * @throws OperationOutcomeError when the id does not exist (404) or access is denied.
   */
  async getObservation(id: string): Promise<WithId<Observation>> {
    await this.login();
    return await this.medplum.readResource("Observation", id);
  }

  /**
   * Replaces an Observation wholesale.
   * The resource must already carry its id - updateResource derives the PUT
   * path from resource.id.
   * @param observation - The complete replacement resource, including id.
   * @returns The stored resource at its new version.
   * @throws OperationOutcomeError when the id does not exist (404).
   */
  async updateObservation(
    observation: WithId<Observation>
  ): Promise<WithId<Observation>> {
    await this.login();
    return await this.medplum.updateResource<Observation>(observation);
  }

  /**
   * Applies RFC6902 JSON Patch operations to an Observation.
   * Operations are built in the domain layer from a flat body, so no caller
   * outside this service ever hands raw paths to Medplum.
   * @param id - The Medplum-assigned Observation id.
   * @param operations - The patch operations to apply, in order.
   * @returns The stored resource at its new version.
   * @throws OperationOutcomeError when the id does not exist or a path does not resolve.
   */
  async patchObservation(
    id: string,
    operations: PatchOperation[]
  ): Promise<WithId<Observation>> {
    await this.login();
    return await this.medplum.patchResource("Observation", id, operations);
  }

  /**
   * Searches Observation resources, always scoped to one LOINC code.
   *
   * URLSearchParams rather than a Record for the same reason as
   * searchEncounters and searchDocumentReferences: a date range repeats the
   * `date` key (date=ge...&date=le...), which a Record cannot express.
   * @param params - Sanitized search params; `code` is required, omitted keys are not sent.
   * @returns Observations for the requested page, with `.bundle.total` populated.
   */
  async searchObservations(
    params: ObservationSearchParams
  ): Promise<ResourceArray<WithId<Observation>>> {
    await this.login();

    // _total=accurate so the Bundle carries a real total - Medplum omits
    // Bundle.total entirely unless _total is explicitly requested.
    const query = new URLSearchParams({ _total: "accurate" });

    // Always sent - this is what keeps one vital's endpoint from returning another's
    query.set("code", params.code);

    if (params.patient !== undefined) {
      query.set("patient", params.patient);
    }
    if (params.encounter !== undefined) {
      query.set("encounter", params.encounter);
    }
    if (params.startDate !== undefined) {
      query.append("date", `ge${params.startDate}`);
    }
    if (params.endDate !== undefined) {
      query.append("date", `le${params.endDate}`);
    }
    if (params._count !== undefined) {
      query.set("_count", String(params._count));
    }
    if (params._offset !== undefined) {
      query.set("_offset", String(params._offset));
    }

    return await this.medplum.searchResources("Observation", query);
  }

  /**
   * Downloads the raw bytes behind a Binary reference.
   * medplum.downloadResponse accepts the "Binary/{id}" form directly.
   * @param url - The attachment url, e.g. "Binary/{id}".
   * @returns The file bytes plus the Content-Type reported by Medplum.
   */
  async downloadBinary(
    url: string
  ): Promise<{ buffer: Buffer; contentType: string | null }> {
    await this.login();

    const response = await this.medplum.downloadResponse(url);
    const arrayBuffer = await response.arrayBuffer();

    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: response.headers.get("content-type"),
    };
  }
}
