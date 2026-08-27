// Type-only imports so @medplum/core is never required ahead of the
// WebSocket polyfill in medplum.service.ts
import type { WithId } from "@medplum/core";
import type { Address, ContactPoint, Patient } from "@medplum/fhirtypes";
import { Service } from "typedi";
import { MedplumService } from "../../services/medplum.service";
import {
  ISO_DATE,
  SEARCH_DATE,
  applyPaginationParams,
  isNonEmptyString,
  isRealDate,
  readSingleParam,
  today,
  validatePaginationParams,
} from "../../utils/validation";
import type {
  CreatePatientInput,
  PatientGender,
  PatientSearchQuery,
} from "./patient.types";

// FHIR R4 administrative-gender value set
const ALLOWED_GENDERS: PatientGender[] = ["male", "female", "other", "unknown"];

/**
 * Validates the raw POST /patients body before any Medplum call is made.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateCreatePatientInput = (body: unknown): string[] => {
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

  // Required birthDate - format, real date, and not in the future
  if (!isNonEmptyString(input.birthDate)) {
    errors.push("birthDate is required and must be a non-empty string");
  } else if (!ISO_DATE.test(input.birthDate)) {
    errors.push("birthDate must be in YYYY-MM-DD format");
  } else if (!isRealDate(input.birthDate)) {
    errors.push("birthDate must be a valid calendar date");
  } else if (input.birthDate > today()) {
    errors.push("birthDate cannot be in the future");
  }

  // Optional gender must belong to the FHIR value set
  if (
    input.gender !== undefined &&
    !ALLOWED_GENDERS.includes(input.gender as PatientGender)
  ) {
    errors.push(`gender must be one of: ${ALLOWED_GENDERS.join(", ")}`);
  }

  // Optional contact fields must be strings when present
  if (input.email !== undefined && !isNonEmptyString(input.email)) {
    errors.push("email must be a non-empty string when provided");
  }
  if (input.phone !== undefined && !isNonEmptyString(input.phone)) {
    errors.push("phone must be a non-empty string when provided");
  }

  return errors;
};

/**
 * Maps the validated flat input onto a typed FHIR R4 Patient resource.
 * Optional fields are omitted entirely rather than set to undefined.
 * @param input - A body that has already passed validateCreatePatientInput.
 * @returns A FHIR R4 Patient ready to be created in Medplum.
 */
export const buildPatientResource = (input: CreatePatientInput): Patient => {
  // Phone/email become telecom entries only when supplied
  const telecom: ContactPoint[] = [];
  if (input.email) {
    telecom.push({ system: "email", value: input.email.trim() });
  }
  if (input.phone) {
    telecom.push({ system: "phone", value: input.phone.trim() });
  }

  const patient: Patient = {
    resourceType: "Patient",
    active: true,
    name: [
      {
        use: "official",
        family: input.lastName.trim(),
        given: [input.firstName.trim()],
      },
    ],
    birthDate: input.birthDate,
  };

  if (input.gender) {
    patient.gender = input.gender;
  }
  if (telecom.length > 0) {
    patient.telecom = telecom;
  }
  if (input.address) {
    const address: Address = { use: "home", ...input.address };
    patient.address = [address];
  }

  return patient;
};

/**
 * Validates the raw GET /patients query string before any Medplum call.
 * @param query - req.query, whose values may be strings, arrays, or undefined.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validatePatientSearchQuery = (query: unknown): string[] => {
  const errors: string[] = [];

  if (typeof query !== "object" || query === null) {
    return ["Query string could not be parsed"];
  }

  const input = query as Record<string, unknown>;

  // name - free-text match against family/given, must be a single non-blank value
  const name = readSingleParam(input.name);
  if (name !== undefined && name.trim().length === 0) {
    errors.push("name must be a single non-empty value when provided");
  }

  // birthdate - YYYY-MM-DD, optionally prefixed with a FHIR comparator
  const birthdate = readSingleParam(input.birthdate);
  if (birthdate !== undefined) {
    const match = SEARCH_DATE.exec(birthdate.trim());
    if (!match) {
      errors.push(
        "birthdate must be YYYY-MM-DD, optionally prefixed with eq/ne/gt/lt/ge/le/sa/eb/ap"
      );
    } else if (!isRealDate(match[2])) {
      errors.push("birthdate must be a valid calendar date");
    }
  }

  // _count / _offset are validated identically across every list endpoint
  errors.push(...validatePaginationParams(input));

  return errors;
};

/**
 * Converts a validated query string into typed, sanitized search params.
 * Applies the default page size when _count is absent.
 * @param query - A query object that has passed validatePatientSearchQuery.
 * @returns Search params safe to hand to medplum.service.
 */
export const buildPatientSearchQuery = (query: unknown): PatientSearchQuery => {
  const input = (query ?? {}) as Record<string, unknown>;
  const params: PatientSearchQuery = {};

  const name = readSingleParam(input.name);
  if (name !== undefined) {
    params.name = name.trim();
  }

  const birthdate = readSingleParam(input.birthdate);
  if (birthdate !== undefined) {
    params.birthdate = birthdate.trim();
  }

  // Always send a bounded page size so an empty query can't fetch everything
  applyPaginationParams(input, params);

  return params;
};

/**
 * Patient orchestration: validate-and-build above, Medplum calls in here.
 *
 * Only the three methods that reach Medplum live on the class - the builders
 * and validators above stay plain functions because they are pure, need no
 * collaborators, and are imported directly by the routes and by tests.
 */
@Service()
export class PatientService {
  constructor(private readonly medplumService: MedplumService) {}

  /**
   * Builds and creates a Patient in Medplum.
   * @param input - A validated create-patient body.
   * @returns The created Patient, including its Medplum-assigned id.
   */
  async createPatient(input: CreatePatientInput): Promise<WithId<Patient>> {
    return await this.medplumService.createPatient(buildPatientResource(input));
  }

  /**
   * Retrieves a Patient by its Medplum id.
   * @param id - The Medplum-assigned Patient id.
   * @returns The matching Patient resource.
   */
  async getPatientById(id: string): Promise<WithId<Patient>> {
    return await this.medplumService.getPatient(id);
  }

  /**
   * Searches Patients, applying validation-safe defaults.
   * @param query - The raw req.query object.
   * @returns The page of matching Patients, with the raw Bundle on `.bundle`.
   */
  async getAllPatients(query: unknown) {
    return await this.medplumService.searchPatients(
      buildPatientSearchQuery(query)
    );
  }
}
