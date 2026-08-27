// Type-only imports so @medplum/core is never required ahead of the
// WebSocket polyfill in medplum.service.ts
import type { WithId } from "@medplum/core";
import type {
  Address,
  ContactPoint,
  Identifier,
  Practitioner,
  PractitionerQualification,
} from "@medplum/fhirtypes";
import { Service } from "typedi";
import { MedplumService } from "../../services/medplum.service";
import {
  ISO_DATE,
  applyPaginationParams,
  isNonEmptyString,
  isRealDate,
  readSingleParam,
  today,
  validatePaginationParams,
} from "../../utils/validation";
import { NPI_SYSTEM, NUCC_SYSTEM } from "../../constants/fhir-systems";
import type {
  CreatePractitionerInput,
  PractitionerGender,
  PractitionerQualificationInput,
  PractitionerSearchQuery,
} from "./practitioner.types";

// FHIR R4 administrative-gender value set (identical to Patient's)
const ALLOWED_GENDERS: PractitionerGender[] = [
  "male",
  "female",
  "other",
  "unknown",
];

// US NPI is exactly 10 digits. Format only - no Luhn check digit validation,
// so common test values like 1234567890 still work.
const NPI_FORMAT = /^\d{10}$/;

/**
 * Validates the raw POST /practitioners body before any Medplum call is made.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateCreatePractitionerInput = (body: unknown): string[] => {
  const errors: string[] = [];

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return ["Request body must be a JSON object"];
  }

  const input = body as Record<string, unknown>;

  // Required name fields
  if (!isNonEmptyString(input.firstName)) {
    errors.push("firstName is required and must be a non-empty string");
  }
  if (!isNonEmptyString(input.lastName)) {
    errors.push("lastName is required and must be a non-empty string");
  }

  // Optional NPI - 10 digits when present
  if (input.npi !== undefined) {
    if (!isNonEmptyString(input.npi)) {
      errors.push("npi must be a non-empty string when provided");
    } else if (!NPI_FORMAT.test(input.npi.trim())) {
      errors.push("npi must be exactly 10 digits");
    }
  }

  // Optional birthDate - same strict checks as Patient, but not required here
  if (input.birthDate !== undefined) {
    if (!isNonEmptyString(input.birthDate)) {
      errors.push("birthDate must be a non-empty string when provided");
    } else if (!ISO_DATE.test(input.birthDate)) {
      errors.push("birthDate must be in YYYY-MM-DD format");
    } else if (!isRealDate(input.birthDate)) {
      errors.push("birthDate must be a valid calendar date");
    } else if (input.birthDate > today()) {
      errors.push("birthDate cannot be in the future");
    }
  }

  // Optional gender must belong to the FHIR value set
  if (
    input.gender !== undefined &&
    !ALLOWED_GENDERS.includes(input.gender as PractitionerGender)
  ) {
    errors.push(`gender must be one of: ${ALLOWED_GENDERS.join(", ")}`);
  }

  // Optional free-text fields must be strings when present
  for (const field of ["prefix", "email", "phone"] as const) {
    if (input[field] !== undefined && !isNonEmptyString(input[field])) {
      errors.push(`${field} must be a non-empty string when provided`);
    }
  }

  // Optional qualifications - each needs a code, since FHIR requires it
  if (input.qualification !== undefined) {
    if (!Array.isArray(input.qualification)) {
      errors.push("qualification must be an array when provided");
    } else {
      input.qualification.forEach((entry: unknown, index: number) => {
        if (typeof entry !== "object" || entry === null) {
          errors.push(`qualification[${index}] must be an object`);
          return;
        }
        const qualification = entry as Record<string, unknown>;
        if (!isNonEmptyString(qualification.code)) {
          errors.push(
            `qualification[${index}].code is required and must be a non-empty string`
          );
        }
      });
    }
  }

  return errors;
};

/** Maps one flat qualification input onto a FHIR PractitionerQualification. */
const buildQualification = (
  input: PractitionerQualificationInput
): PractitionerQualification => {
  const qualification: PractitionerQualification = {
    code: {
      coding: [
        {
          system: NUCC_SYSTEM,
          code: input.code.trim(),
          ...(input.display ? { display: input.display.trim() } : {}),
        },
      ],
      ...(input.display ? { text: input.display.trim() } : {}),
    },
  };

  // Display-only Reference - avoids fabricating an Organization resource
  if (input.issuer) {
    qualification.issuer = { display: input.issuer.trim() };
  }

  return qualification;
};

/**
 * Maps the validated flat input onto a typed FHIR R4 Practitioner resource.
 * Optional fields are omitted entirely rather than set to undefined.
 * @param input - A body that has already passed validateCreatePractitionerInput.
 * @returns A FHIR R4 Practitioner ready to be created in Medplum.
 */
export const buildPractitionerResource = (
  input: CreatePractitionerInput
): Practitioner => {
  // Phone/email become telecom entries only when supplied
  const telecom: ContactPoint[] = [];
  if (input.email) {
    telecom.push({ system: "email", value: input.email.trim() });
  }
  if (input.phone) {
    telecom.push({ system: "phone", value: input.phone.trim() });
  }

  const practitioner: Practitioner = {
    resourceType: "Practitioner",
    active: true,
    name: [
      {
        use: "official",
        family: input.lastName.trim(),
        given: [input.firstName.trim()],
        ...(input.prefix ? { prefix: [input.prefix.trim()] } : {}),
      },
    ],
  };

  // NPI becomes the sole identifier, scoped to the canonical us-npi system
  if (input.npi) {
    const identifier: Identifier = {
      system: NPI_SYSTEM,
      value: input.npi.trim(),
    };
    practitioner.identifier = [identifier];
  }
  if (input.birthDate) {
    practitioner.birthDate = input.birthDate;
  }
  if (input.gender) {
    practitioner.gender = input.gender;
  }
  if (telecom.length > 0) {
    practitioner.telecom = telecom;
  }
  if (input.address) {
    const address: Address = { use: "work", ...input.address };
    practitioner.address = [address];
  }
  if (input.qualification && input.qualification.length > 0) {
    practitioner.qualification = input.qualification.map(buildQualification);
  }

  return practitioner;
};

/**
 * Validates the raw GET /practitioners query string before any Medplum call.
 * @param query - req.query, whose values may be strings, arrays, or undefined.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validatePractitionerSearchQuery = (query: unknown): string[] => {
  const errors: string[] = [];

  if (typeof query !== "object" || query === null) {
    return ["Query string could not be parsed"];
  }

  const input = query as Record<string, unknown>;

  // name - free-text match against family/given, single non-blank value
  const name = readSingleParam(input.name);
  if (name !== undefined && name.trim().length === 0) {
    errors.push("name must be a single non-empty value when provided");
  }

  // identifier - bare NPI value or a full "system|value" token
  const identifier = readSingleParam(input.identifier);
  if (identifier !== undefined && identifier.trim().length === 0) {
    errors.push("identifier must be a single non-empty value when provided");
  }

  // _count / _offset are validated identically across every list endpoint
  errors.push(...validatePaginationParams(input));

  return errors;
};

/**
 * Converts a validated query string into typed, sanitized search params.
 * Applies the shared default page size when _count is absent.
 * @param query - A query object that has passed validatePractitionerSearchQuery.
 * @returns Search params safe to hand to medplum.service.
 */
export const buildPractitionerSearchQuery = (
  query: unknown
): PractitionerSearchQuery => {
  const input = (query ?? {}) as Record<string, unknown>;
  const params: PractitionerSearchQuery = {};

  const name = readSingleParam(input.name);
  if (name !== undefined) {
    params.name = name.trim();
  }

  const identifier = readSingleParam(input.identifier);
  if (identifier !== undefined) {
    params.identifier = identifier.trim();
  }

  // Always send a bounded page size so an empty query can't fetch everything
  applyPaginationParams(input, params);

  return params;
};

/**
 * Practitioner orchestration: validate-and-build above, Medplum calls in here.
 *
 * Only the three methods that reach Medplum live on the class - the builders
 * and validators above stay plain functions because they are pure, need no
 * collaborators, and are imported directly by the routes and by tests.
 */
@Service()
export class PractitionerService {
  constructor(private readonly medplumService: MedplumService) {}

  /**
   * Builds and creates a Practitioner in Medplum.
   * @param input - A validated create-practitioner body.
   * @returns The created Practitioner, including its Medplum-assigned id.
   */
  async createPractitioner(
    input: CreatePractitionerInput
  ): Promise<WithId<Practitioner>> {
    return await this.medplumService.createPractitioner(
      buildPractitionerResource(input)
    );
  }

  /**
   * Retrieves a Practitioner by its Medplum id.
   * @param id - The Medplum-assigned Practitioner id.
   * @returns The matching Practitioner resource.
   */
  async getPractitionerById(id: string): Promise<WithId<Practitioner>> {
    return await this.medplumService.getPractitioner(id);
  }

  /**
   * Searches Practitioners, applying validation-safe defaults.
   * @param query - The raw req.query object.
   * @returns The page of matching Practitioners, with the raw Bundle on `.bundle`.
   */
  async getAllPractitioners(query: unknown) {
    return await this.medplumService.searchPractitioners(
      buildPractitionerSearchQuery(query)
    );
  }
}
