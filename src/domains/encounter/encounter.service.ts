// Type-only imports so @medplum/core is never required ahead of the
// WebSocket polyfill in medplum.service.ts
import type { WithId } from "@medplum/core";
import type { Encounter, Period } from "@medplum/fhirtypes";
import { Service } from "typedi";
import { MedplumService } from "../../services/medplum.service";
import { isFhirDateTime, isNonEmptyString } from "../../utils/validation";
import { ACT_CODE_SYSTEM } from "../../constants/fhir-systems";
import {
  ENCOUNTER_CLASS_MAP,
  type EncounterClassKey,
} from "../../constants/mappings";
import type {
  CreateEncounterInput,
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
}
