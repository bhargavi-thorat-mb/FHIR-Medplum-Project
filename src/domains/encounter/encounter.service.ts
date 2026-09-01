// Type-only imports so @medplum/core is never required ahead of the
// WebSocket polyfill in medplum.service.ts
import type { WithId } from "@medplum/core";
import type { Encounter, Period } from "@medplum/fhirtypes";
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
import { ACT_CODE_SYSTEM } from "../../constants/fhir-systems";
import {
  ENCOUNTER_CLASS_MAP,
  type EncounterClassKey,
} from "../../constants/mappings";
import type {
  CreateEncounterInput,
  EncounterSearchQuery,
  EncounterStatus,
} from "./encounter.types";

// FHIR R4 encounter-status value set
const ALLOWED_STATUSES: EncounterStatus[] = [
  "planned",
  "arrived",
  "triaged",
  "in-progress",
  "onleave",
  "finished",
  "cancelled",
  "entered-in-error",
  "unknown",
];

// Friendly class names we accept, derived from the map so the two can't drift
const ALLOWED_CLASSES = Object.keys(ENCOUNTER_CLASS_MAP) as EncounterClassKey[];

/**
 * Validates the raw POST /encounters body before any Medplum call is made.
 * Reference ids are checked for shape only - whether they actually resolve is
 * left to Medplum, whose error surfaces through toHttpError.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateCreateEncounterInput = (body: unknown): string[] => {
  const errors: string[] = [];

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return ["Request body must be a JSON object"];
  }

  const input = body as Record<string, unknown>;

  // Required reference ids - existence is Medplum's job, not ours
  if (!isNonEmptyString(input.patientId)) {
    errors.push("patientId is required and must be a non-empty string");
  }
  if (!isNonEmptyString(input.practitionerId)) {
    errors.push("practitionerId is required and must be a non-empty string");
  }

  // status - required by FHIR
  if (!isNonEmptyString(input.status)) {
    errors.push("status is required and must be a non-empty string");
  } else if (!ALLOWED_STATUSES.includes(input.status as EncounterStatus)) {
    errors.push(`status must be one of: ${ALLOWED_STATUSES.join(", ")}`);
  }

  // class - required by FHIR, accepted as a friendly name
  if (!isNonEmptyString(input.class)) {
    errors.push("class is required and must be a non-empty string");
  } else if (!ALLOWED_CLASSES.includes(input.class as EncounterClassKey)) {
    errors.push(`class must be one of: ${ALLOWED_CLASSES.join(", ")}`);
  }

  // period bounds - FHIR dateTime, so a date or a full timestamp
  for (const field of ["startDate", "endDate"] as const) {
    if (input[field] === undefined) {
      continue;
    }
    if (!isNonEmptyString(input[field])) {
      errors.push(`${field} must be a non-empty string when provided`);
    } else if (!isFhirDateTime(input[field])) {
      errors.push(
        `${field} must be a valid date (YYYY-MM-DD) or dateTime (YYYY-MM-DDThh:mm:ssZ)`
      );
    }
  }

  // An encounter cannot finish before it starts
  if (
    isNonEmptyString(input.startDate) &&
    isNonEmptyString(input.endDate) &&
    isFhirDateTime(input.startDate) &&
    isFhirDateTime(input.endDate) &&
    new Date(input.endDate) < new Date(input.startDate)
  ) {
    errors.push("endDate cannot be before startDate");
  }

  return errors;
};

/**
 * Maps the validated flat input onto a typed FHIR R4 Encounter resource.
 * Optional fields are omitted entirely rather than set to undefined.
 * @param input - A body that has already passed validateCreateEncounterInput.
 * @returns A FHIR R4 Encounter ready to be created in Medplum.
 */
export const buildEncounterResource = (
  input: CreateEncounterInput
): Encounter => {
  const encounterClass = ENCOUNTER_CLASS_MAP[input.class];

  const encounter: Encounter = {
    resourceType: "Encounter",
    status: input.status,
    // class is a single Coding, not a CodeableConcept
    class: {
      system: ACT_CODE_SYSTEM,
      code: encounterClass.code,
      display: encounterClass.display,
    },
    // References, not inline data - Medplum validates that these resolve
    subject: { reference: `Patient/${input.patientId.trim()}` },
    participant: [
      {
        individual: {
          reference: `Practitioner/${input.practitionerId.trim()}`,
        },
      },
    ],
  };

  // period is only set when at least one bound was supplied
  const period: Period = {};
  if (input.startDate) {
    period.start = input.startDate.trim();
  }
  if (input.endDate) {
    period.end = input.endDate.trim();
  }
  if (period.start || period.end) {
    encounter.period = period;
  }

  return encounter;
};

/**
 * Validates the raw GET /encounters query string before any Medplum call.
 * @param query - req.query, whose values may be strings, arrays, or undefined.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateEncounterSearchQuery = (query: unknown): string[] => {
  const errors: string[] = [];

  if (typeof query !== "object" || query === null) {
    return ["Query string could not be parsed"];
  }

  const input = query as Record<string, unknown>;

  // patient - a bare id or a full reference, single non-blank value
  const patient = readSingleParam(input.patient);
  if (patient !== undefined && patient.trim().length === 0) {
    errors.push("patient must be a single non-empty value when provided");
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

  // A range cannot end before it starts - same check as the create path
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
 * Applies the shared default page size when _count is absent.
 * @param query - A query object that has passed validateEncounterSearchQuery.
 * @returns Search params safe to hand to medplum.service.
 */
export const buildEncounterSearchQuery = (
  query: unknown
): EncounterSearchQuery => {
  const input = (query ?? {}) as Record<string, unknown>;
  const params: EncounterSearchQuery = {};

  // Accept a bare id or a full reference for convenience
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
 * Encounter orchestration: validate-and-build above, Medplum calls in here.
 *
 * Only the two methods that reach Medplum live on the class - the validator
 * and builder above stay plain functions because they are pure, need no
 * collaborators, and are imported directly by the routes and by tests.
 */
@Service()
export class EncounterService {
  constructor(private readonly medplumService: MedplumService) {}

  /**
   * Builds and creates an Encounter in Medplum.
   * @param input - A validated create-encounter body.
   * @returns The created Encounter, including its Medplum-assigned id.
   * @throws OperationOutcomeError when the Patient or Practitioner reference
   * does not resolve - validateCreateEncounterInput only checks id shape.
   */
  async createEncounter(
    input: CreateEncounterInput
  ): Promise<WithId<Encounter>> {
    return await this.medplumService.createEncounter(
      buildEncounterResource(input)
    );
  }

  /**
   * Retrieves an Encounter by its Medplum id.
   * @param id - The Medplum-assigned Encounter id.
   * @returns The matching Encounter resource.
   */
  async getEncounterById(id: string): Promise<WithId<Encounter>> {
    return await this.medplumService.getEncounter(id);
  }

  /**
   * Searches Encounters, applying validation-safe defaults.
   * @param query - The raw req.query object.
   * @returns The page of matching Encounters, with the raw Bundle on `.bundle`.
   */
  async getAllEncounters(query: unknown) {
    return await this.medplumService.searchEncounters(
      buildEncounterSearchQuery(query)
    );
  }
}
