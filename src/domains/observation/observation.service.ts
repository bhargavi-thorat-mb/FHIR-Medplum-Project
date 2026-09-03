// Type-only imports so @medplum/core is never required ahead of the
// WebSocket polyfill in medplum.service.ts
import type { PatchOperation, WithId } from "@medplum/core";
import type { Observation, ObservationComponent } from "@medplum/fhirtypes";
import { Service } from "typedi";
import {
  LOINC_SYSTEM,
  OBSERVATION_CATEGORY_SYSTEM,
  UCUM_SYSTEM,
} from "../../constants/fhir-systems";
import {
  BLOOD_GLUCOSE,
  BLOOD_PRESSURE_COMPONENTS,
  BLOOD_PRESSURE_PANEL,
  BODY_TEMPERATURE,
  HEART_RATE,
  VITAL_SIGNS_CATEGORY,
} from "../../constants/mappings";
import { MedplumService } from "../../services/medplum.service";
import {
  applyPaginationParams,
  isFhirDateTime,
  isNonEmptyString,
  readSingleParam,
  toReference,
  validatePaginationParams,
} from "../../utils/validation";
import type {
  CreateBloodGlucoseInput,
  CreateBloodPressureInput,
  CreateHeartRateInput,
  CreateSingleValueVitalInput,
  CreateTemperatureInput,
  CreateVitalInputBase,
  ObservationSearchQuery,
  ObservationStatus,
  PatchBloodGlucoseInput,
  PatchBloodPressureInput,
  PatchHeartRateInput,
  PatchSingleValueVitalInput,
  PatchTemperatureInput,
  UpdateBloodGlucoseInput,
  UpdateBloodPressureInput,
  UpdateHeartRateInput,
  UpdateTemperatureInput,
} from "./observation.types";

// FHIR observation-status value set. A client may set this on create/update
// but never on patch - see buildVitalPatchOperations.
const ALLOWED_STATUSES = [
  "registered",
  "preliminary",
  "final",
  "amended",
  "corrected",
  "cancelled",
  "entered-in-error",
  "unknown",
] as const;

// Status applied when a create/update body omits one.
const DEFAULT_STATUS: ObservationStatus = "final";

/**
 * Plausibility bounds per reading, in the unit hardcoded for that vital.
 *
 * These are sanity limits, not clinical reference ranges - the point is to
 * reject transposed digits and unit mix-ups, not to flag abnormal readings.
 * A value outside these is far likelier to be a data-entry error than a real
 * measurement.
 */
const VITAL_RANGES = {
  systolic: { min: 60, max: 260 },
  diastolic: { min: 30, max: 150 },
  heartRate: { min: 20, max: 300 },
  temperature: { min: 25, max: 45 },
  bloodGlucose: { min: 20, max: 600 },
} as const;

/**
 * Validates the fields every vital's create/update body shares.
 * @param input - The unparsed request body, already known to be an object.
 * @returns Human-readable error messages; empty array means valid.
 */
const validateVitalBaseFields = (input: Record<string, unknown>): string[] => {
  const errors: string[] = [];

  // Required reference ids - whether they resolve is Medplum's job
  for (const field of ["patientId", "encounterId"] as const) {
    if (!isNonEmptyString(input[field])) {
      errors.push(`${field} is required and must be a non-empty string`);
    }
  }

  // status - optional, but must belong to the FHIR value set when present
  if (input.status !== undefined) {
    if (!isNonEmptyString(input.status)) {
      errors.push("status must be a non-empty string when provided");
    } else if (
      !ALLOWED_STATUSES.includes(
        input.status as (typeof ALLOWED_STATUSES)[number]
      )
    ) {
      errors.push(`status must be one of: ${ALLOWED_STATUSES.join(", ")}`);
    }
  }

  // effectiveDateTime - optional, FHIR dateTime when present
  if (input.effectiveDateTime !== undefined) {
    if (!isNonEmptyString(input.effectiveDateTime)) {
      errors.push(
        "effectiveDateTime must be a non-empty string when provided"
      );
    } else if (!isFhirDateTime(input.effectiveDateTime.trim())) {
      errors.push(
        "effectiveDateTime must be a valid date (YYYY-MM-DD) or dateTime (YYYY-MM-DDThh:mm:ssZ)"
      );
    }
  }

  return errors;
};

/**
 * Validates one numeric reading against its plausibility range.
 * Rejects NaN and Infinity explicitly - both are typeof "number" and would
 * otherwise sail through a bare comparison.
 * @param value - The raw value from the request body.
 * @param field - The field name, used in the error message.
 * @param range - The min/max bounds for this reading.
 * @param required - Whether an absent value is itself an error.
 * @returns Human-readable error messages; empty array means valid.
 */
const validateReading = (
  value: unknown,
  field: string,
  range: { min: number; max: number },
  required: boolean
): string[] => {
  if (value === undefined) {
    return required ? [`${field} is required and must be a number`] : [];
  }

  if (typeof value !== "number" || !Number.isFinite(value)) {
    return [`${field} must be a finite number`];
  }

  if (value < range.min || value > range.max) {
    return [`${field} must be between ${range.min} and ${range.max}`];
  }

  return [];
};

/**
 * Builds the fields every vital's Observation shares.
 * category is always vital-signs, and effectiveDateTime defaults to now so a
 * reading is never stored without a time.
 * @param input - A validated create/update body.
 * @returns The common Observation fields, ready to be spread.
 */
const buildVitalBase = (input: CreateVitalInputBase) => ({
  resourceType: "Observation" as const,
  status: input.status ?? DEFAULT_STATUS,
  category: [
    {
      coding: [
        {
          system: OBSERVATION_CATEGORY_SYSTEM,
          code: VITAL_SIGNS_CATEGORY.code,
          display: VITAL_SIGNS_CATEGORY.display,
        },
      ],
    },
  ],
  // References, not inline data - Medplum validates that these resolve
  subject: { reference: `Patient/${input.patientId.trim()}` },
  encounter: { reference: `Encounter/${input.encounterId.trim()}` },
  effectiveDateTime:
    input.effectiveDateTime?.trim() ?? new Date().toISOString(),
});

/**
 * Carries forward the fields a full replace does not own.
 *
 * `status` falls back to the stored value rather than to DEFAULT_STATUS: a PUT
 * that omitted status would otherwise silently reset a reading previously
 * marked "corrected" by PATCH. Likewise effectiveDateTime - editing a record
 * does not change when the measurement was taken. `meta` is left off so
 * Medplum assigns the next versionId itself.
 * @param built - The freshly built replacement resource.
 * @param existing - The resource as currently stored.
 * @param suppliedStatus - status from the request body, if any.
 * @param suppliedEffective - effectiveDateTime from the request body, if any.
 * @returns The replacement resource carrying its id and preserved fields.
 */
const carryForwardVitalFields = (
  built: Observation,
  existing: WithId<Observation>,
  suppliedStatus: ObservationStatus | undefined,
  suppliedEffective: string | undefined
): WithId<Observation> => ({
  ...built,
  id: existing.id,
  status: suppliedStatus ?? existing.status,
  effectiveDateTime:
    suppliedEffective?.trim() ??
    existing.effectiveDateTime ??
    built.effectiveDateTime,
  ...(existing.issued ? { issued: existing.issued } : {}),
});

/**
 * Validates a partial update body against the fields a vital allows patching.
 *
 * status is deliberately absent from every vital's patchable set: a patch
 * always marks the reading "corrected" (see buildVitalPatchOperations), so
 * letting a client also set it would be contradictory.
 * @param body - The unparsed request body.
 * @param numericFields - The vital's numeric fields and their ranges.
 * @returns Human-readable error messages; empty array means valid.
 */
const validateVitalPatchInput = (
  body: unknown,
  numericFields: Record<string, { min: number; max: number }>
): string[] => {
  const errors: string[] = [];

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return ["Request body must be a JSON object"];
  }

  const input = body as Record<string, unknown>;
  const patchable = [...Object.keys(numericFields), "effectiveDateTime"];

  const unknown = Object.keys(input).filter((key) => !patchable.includes(key));
  if (unknown.length > 0) {
    errors.push(
      `unsupported field(s): ${unknown.join(", ")} - patchable fields are: ${patchable.join(", ")}`
    );
  }

  const supplied = patchable.filter((field) => input[field] !== undefined);
  if (supplied.length === 0) {
    errors.push(`at least one of ${patchable.join(", ")} must be provided`);
  }

  for (const [field, range] of Object.entries(numericFields)) {
    errors.push(...validateReading(input[field], field, range, false));
  }

  if (input.effectiveDateTime !== undefined) {
    if (!isNonEmptyString(input.effectiveDateTime)) {
      errors.push(
        "effectiveDateTime must be a non-empty string when provided"
      );
    } else if (!isFhirDateTime(input.effectiveDateTime.trim())) {
      errors.push(
        "effectiveDateTime must be a valid date (YYYY-MM-DD) or dateTime (YYYY-MM-DDThh:mm:ssZ)"
      );
    }
  }

  return errors;
};

/**
 * Appends the status operation every patch carries.
 *
 * A patched reading is by definition a correction to something already
 * recorded, so status is forced to "corrected" as the last operation on every
 * successful patch. The client has no way to set status here, which is why
 * validateVitalPatchInput rejects it as an unsupported field.
 * @param operations - The field operations built for this vital.
 * @returns The operations plus the trailing status replace.
 */
const withCorrectedStatus = (
  operations: PatchOperation[]
): PatchOperation[] => [
  ...operations,
  { op: "replace", path: "/status", value: "corrected" },
];

/**
 * Builds the effectiveDateTime patch operation, if the body supplied one.
 * @param effectiveDateTime - The value from a validated patch body.
 * @returns Zero or one operation.
 */
const effectiveDateTimeOperation = (
  effectiveDateTime: string | undefined
): PatchOperation[] =>
  effectiveDateTime === undefined
    ? []
    : [
        {
          op: "replace",
          path: "/effectiveDateTime",
          value: effectiveDateTime.trim(),
        },
      ];

/**
 * Validates the raw query string on any vital's list endpoint.
 * Shared by all four - none of them accept a code filter, so there is nothing
 * vital-specific to check here.
 * @param query - req.query, whose values may be strings, arrays, or undefined.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateObservationSearchQuery = (query: unknown): string[] => {
  const errors: string[] = [];

  if (typeof query !== "object" || query === null) {
    return ["Query string could not be parsed"];
  }

  const input = query as Record<string, unknown>;

  // Reference filters must each be a single non-blank value
  for (const field of ["patient", "encounter"] as const) {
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

  // A range cannot end before it starts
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
 * @param query - A query object that has passed validateObservationSearchQuery.
 * @returns Search params safe to hand to medplum.service, minus the LOINC code.
 */
export const buildObservationSearchQuery = (
  query: unknown
): ObservationSearchQuery => {
  const input = (query ?? {}) as Record<string, unknown>;
  const params: ObservationSearchQuery = {};

  // Accept a bare id or a full reference for convenience
  const patient = readSingleParam(input.patient);
  if (patient !== undefined) {
    params.patient = toReference(patient, "Patient");
  }

  const encounter = readSingleParam(input.encounter);
  if (encounter !== undefined) {
    params.encounter = toReference(encounter, "Encounter");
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
 * Validates the raw POST /observation/bloodpressure body.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateCreateBloodPressureInput = (body: unknown): string[] => {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return ["Request body must be a JSON object"];
  }

  const input = body as Record<string, unknown>;

  return [
    ...validateVitalBaseFields(input),
    ...validateReading(
      input.systolic,
      "systolic",
      VITAL_RANGES.systolic,
      true
    ),
    ...validateReading(
      input.diastolic,
      "diastolic",
      VITAL_RANGES.diastolic,
      true
    ),
  ];
};

/**
 * Validates the raw PUT /observation/bloodpressure/:id body.
 * Same rules as create - a full replace supplies every field create does.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateUpdateBloodPressureInput = (body: unknown): string[] =>
  validateCreateBloodPressureInput(body);

/**
 * Builds one blood pressure component with its own coding and value.
 * @param key - Which component to build.
 * @param value - The reading, already validated.
 * @returns A typed FHIR ObservationComponent.
 */
const buildBloodPressureComponent = (
  key: "systolic" | "diastolic",
  value: number
): ObservationComponent => {
  const component = BLOOD_PRESSURE_COMPONENTS[key];

  return {
    code: {
      coding: [
        {
          system: LOINC_SYSTEM,
          code: component.code,
          display: component.display,
        },
      ],
      text: component.display,
    },
    valueQuantity: {
      value,
      unit: component.unitDisplay,
      system: UCUM_SYSTEM,
      code: component.unitCode,
    },
  };
};

/**
 * Maps a validated blood pressure body onto a typed FHIR R4 Observation.
 *
 * A panel, not a single value: the resource carries no top-level
 * valueQuantity, and the two readings live in `component` instead. Component
 * order is systolic then diastolic, which buildBloodPressurePatchOperations
 * relies on when addressing /component/0 and /component/1.
 * @param input - A body that has passed validateCreateBloodPressureInput.
 * @returns A FHIR R4 Observation ready to be created in Medplum.
 */
export const buildBloodPressureResource = (
  input: CreateBloodPressureInput
): Observation => ({
  ...buildVitalBase(input),
  code: {
    coding: [
      {
        system: LOINC_SYSTEM,
        code: BLOOD_PRESSURE_PANEL.code,
        display: BLOOD_PRESSURE_PANEL.display,
      },
    ],
    text: BLOOD_PRESSURE_PANEL.display,
  },
  component: [
    buildBloodPressureComponent("systolic", input.systolic),
    buildBloodPressureComponent("diastolic", input.diastolic),
  ],
});

/**
 * Rebuilds a stored blood pressure Observation with replacement values.
 * @param input - A body that has passed validateUpdateBloodPressureInput.
 * @param existing - The resource as currently stored.
 * @returns The complete replacement resource, carrying its id.
 */
export const buildUpdatedBloodPressureResource = (
  input: UpdateBloodPressureInput,
  existing: WithId<Observation>
): WithId<Observation> =>
  carryForwardVitalFields(
    buildBloodPressureResource(input),
    existing,
    input.status,
    input.effectiveDateTime
  );

/**
 * Validates the raw PATCH /observation/bloodpressure/:id body.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validatePatchBloodPressureInput = (body: unknown): string[] =>
  validateVitalPatchInput(body, {
    systolic: VITAL_RANGES.systolic,
    diastolic: VITAL_RANGES.diastolic,
  });

/**
 * Translates a validated blood pressure patch body into RFC6902 operations.
 *
 * Addresses components positionally, which is safe only because
 * buildBloodPressureResource always writes systolic at index 0 and diastolic
 * at index 1 - the two must stay in step.
 * @param input - A body that has passed validatePatchBloodPressureInput.
 * @returns The operations to apply, ending with the forced status replace.
 */
export const buildBloodPressurePatchOperations = (
  input: PatchBloodPressureInput
): PatchOperation[] => {
  const operations: PatchOperation[] = [];

  if (input.systolic !== undefined) {
    operations.push({
      op: "replace",
      path: "/component/0/valueQuantity/value",
      value: input.systolic,
    });
  }

  if (input.diastolic !== undefined) {
    operations.push({
      op: "replace",
      path: "/component/1/valueQuantity/value",
      value: input.diastolic,
    });
  }

  operations.push(...effectiveDateTimeOperation(input.effectiveDateTime));

  return withCorrectedStatus(operations);
};

/**
 * The shape every single-value vital's constant satisfies.
 * Structural, not a union of the three consts, so adding a fourth
 * single-value vital needs no change here.
 */
interface SingleValueVital {
  readonly code: string;
  readonly display: string;
  readonly unitCode: string;
  readonly unitDisplay: string;
}

/**
 * Validates a create/update body for any single-value vital.
 * @param body - The unparsed request body.
 * @param range - The plausibility bounds for this vital's reading.
 * @returns Human-readable error messages; empty array means valid.
 */
const validateSingleValueInput = (
  body: unknown,
  range: { min: number; max: number }
): string[] => {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return ["Request body must be a JSON object"];
  }

  const input = body as Record<string, unknown>;

  return [
    ...validateVitalBaseFields(input),
    ...validateReading(input.value, "value", range, true),
  ];
};

/**
 * Maps a validated single-value body onto a typed FHIR R4 Observation.
 * The reading sits directly on valueQuantity - no component array, which is
 * what distinguishes these three from the blood pressure panel.
 * @param input - A validated create/update body.
 * @param vital - The vital's hardcoded LOINC code and UCUM unit.
 * @returns A FHIR R4 Observation ready to be created in Medplum.
 */
const buildSingleValueResource = (
  input: CreateSingleValueVitalInput,
  vital: SingleValueVital
): Observation => ({
  ...buildVitalBase(input),
  code: {
    coding: [
      {
        system: LOINC_SYSTEM,
        code: vital.code,
        display: vital.display,
      },
    ],
    text: vital.display,
  },
  valueQuantity: {
    value: input.value,
    unit: vital.unitDisplay,
    system: UCUM_SYSTEM,
    code: vital.unitCode,
  },
});

/**
 * Translates a validated single-value patch body into RFC6902 operations.
 * @param input - A validated patch body.
 * @returns The operations to apply, ending with the forced status replace.
 */
const buildSingleValuePatchOperations = (
  input: PatchSingleValueVitalInput
): PatchOperation[] => {
  const operations: PatchOperation[] = [];

  if (input.value !== undefined) {
    operations.push({
      op: "replace",
      path: "/valueQuantity/value",
      value: input.value,
    });
  }

  operations.push(...effectiveDateTimeOperation(input.effectiveDateTime));

  return withCorrectedStatus(operations);
};

/**
 * Validates the raw POST /observation/heartrate body.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateCreateHeartRateInput = (body: unknown): string[] =>
  validateSingleValueInput(body, VITAL_RANGES.heartRate);

/**
 * Validates the raw PUT /observation/heartrate/:id body.
 * Same rules as create - a full replace supplies every field create does.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateUpdateHeartRateInput = (body: unknown): string[] =>
  validateCreateHeartRateInput(body);

/**
 * Maps a validated heart rate body onto a typed FHIR R4 Observation.
 * @param input - A body that has passed validateCreateHeartRateInput.
 * @returns A FHIR R4 Observation ready to be created in Medplum.
 */
export const buildHeartRateResource = (
  input: CreateHeartRateInput
): Observation => buildSingleValueResource(input, HEART_RATE);

/**
 * Rebuilds a stored heart rate Observation with a replacement value.
 * @param input - A body that has passed validateUpdateHeartRateInput.
 * @param existing - The resource as currently stored.
 * @returns The complete replacement resource, carrying its id.
 */
export const buildUpdatedHeartRateResource = (
  input: UpdateHeartRateInput,
  existing: WithId<Observation>
): WithId<Observation> =>
  carryForwardVitalFields(
    buildHeartRateResource(input),
    existing,
    input.status,
    input.effectiveDateTime
  );

/**
 * Validates the raw PATCH /observation/heartrate/:id body.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validatePatchHeartRateInput = (body: unknown): string[] =>
  validateVitalPatchInput(body, { value: VITAL_RANGES.heartRate });

/**
 * Translates a validated heart rate patch body into RFC6902 operations.
 * @param input - A body that has passed validatePatchHeartRateInput.
 * @returns The operations to apply, ending with the forced status replace.
 */
export const buildHeartRatePatchOperations = (
  input: PatchHeartRateInput
): PatchOperation[] => buildSingleValuePatchOperations(input);

/**
 * Validates the raw POST /observation/temperature body.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateCreateTemperatureInput = (body: unknown): string[] =>
  validateSingleValueInput(body, VITAL_RANGES.temperature);

/**
 * Validates the raw PUT /observation/temperature/:id body.
 * Same rules as create - a full replace supplies every field create does.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateUpdateTemperatureInput = (body: unknown): string[] =>
  validateCreateTemperatureInput(body);

/**
 * Maps a validated temperature body onto a typed FHIR R4 Observation.
 * Always degrees Celsius - the unit is never client-supplied, so a
 * Fahrenheit value sent by mistake is caught by the 25-45 range instead of
 * being silently stored under the wrong unit.
 * @param input - A body that has passed validateCreateTemperatureInput.
 * @returns A FHIR R4 Observation ready to be created in Medplum.
 */
export const buildTemperatureResource = (
  input: CreateTemperatureInput
): Observation => buildSingleValueResource(input, BODY_TEMPERATURE);

/**
 * Rebuilds a stored temperature Observation with a replacement value.
 * @param input - A body that has passed validateUpdateTemperatureInput.
 * @param existing - The resource as currently stored.
 * @returns The complete replacement resource, carrying its id.
 */
export const buildUpdatedTemperatureResource = (
  input: UpdateTemperatureInput,
  existing: WithId<Observation>
): WithId<Observation> =>
  carryForwardVitalFields(
    buildTemperatureResource(input),
    existing,
    input.status,
    input.effectiveDateTime
  );

/**
 * Validates the raw PATCH /observation/temperature/:id body.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validatePatchTemperatureInput = (body: unknown): string[] =>
  validateVitalPatchInput(body, { value: VITAL_RANGES.temperature });

/**
 * Translates a validated temperature patch body into RFC6902 operations.
 * @param input - A body that has passed validatePatchTemperatureInput.
 * @returns The operations to apply, ending with the forced status replace.
 */
export const buildTemperaturePatchOperations = (
  input: PatchTemperatureInput
): PatchOperation[] => buildSingleValuePatchOperations(input);

/**
 * Validates the raw POST /observation/bloodglucose body.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateCreateBloodGlucoseInput = (body: unknown): string[] =>
  validateSingleValueInput(body, VITAL_RANGES.bloodGlucose);

/**
 * Validates the raw PUT /observation/bloodglucose/:id body.
 * Same rules as create - a full replace supplies every field create does.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validateUpdateBloodGlucoseInput = (body: unknown): string[] =>
  validateCreateBloodGlucoseInput(body);

/**
 * Maps a validated blood glucose body onto a typed FHIR R4 Observation.
 * Always mg/dL - a site reporting mmol/L would need its own vital rather than
 * a unit field, since the unit is fixed server-side.
 * @param input - A body that has passed validateCreateBloodGlucoseInput.
 * @returns A FHIR R4 Observation ready to be created in Medplum.
 */
export const buildBloodGlucoseResource = (
  input: CreateBloodGlucoseInput
): Observation => buildSingleValueResource(input, BLOOD_GLUCOSE);

/**
 * Rebuilds a stored blood glucose Observation with a replacement value.
 * @param input - A body that has passed validateUpdateBloodGlucoseInput.
 * @param existing - The resource as currently stored.
 * @returns The complete replacement resource, carrying its id.
 */
export const buildUpdatedBloodGlucoseResource = (
  input: UpdateBloodGlucoseInput,
  existing: WithId<Observation>
): WithId<Observation> =>
  carryForwardVitalFields(
    buildBloodGlucoseResource(input),
    existing,
    input.status,
    input.effectiveDateTime
  );

/**
 * Validates the raw PATCH /observation/bloodglucose/:id body.
 * @param body - The unparsed request body.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validatePatchBloodGlucoseInput = (body: unknown): string[] =>
  validateVitalPatchInput(body, { value: VITAL_RANGES.bloodGlucose });

/**
 * Translates a validated blood glucose patch body into RFC6902 operations.
 * @param input - A body that has passed validatePatchBloodGlucoseInput.
 * @returns The operations to apply, ending with the forced status replace.
 */
export const buildBloodGlucosePatchOperations = (
  input: PatchBloodGlucoseInput
): PatchOperation[] => buildSingleValuePatchOperations(input);

/**
 * Every Medplum call the Observation domain makes, across all four vitals.
 *
 * One class rather than one per vital: they are the same FHIR resource type
 * and differ only in which LOINC constant they read. Each getAll<Vital>s
 * hardcodes its own code into the search params, so a vital's list endpoint
 * cannot return another vital's readings.
 */
@Service()
export class ObservationService {
  constructor(private readonly medplumService: MedplumService) {}

  /**
   * Builds and creates a blood pressure Observation.
   * @param input - A validated create body.
   * @returns The created Observation, including its Medplum-assigned id.
   */
  async createBloodPressure(
    input: CreateBloodPressureInput
  ): Promise<WithId<Observation>> {
    return await this.medplumService.createObservation(
      buildBloodPressureResource(input)
    );
  }

  /**
   * Retrieves a blood pressure Observation by its Medplum id.
   * @param id - The Medplum-assigned Observation id.
   * @returns The matching Observation resource.
   */
  async getBloodPressureById(id: string): Promise<WithId<Observation>> {
    return await this.medplumService.getObservation(id);
  }

  /**
   * Searches blood pressure Observations, scoped to the panel LOINC code.
   * @param query - The raw req.query object.
   * @returns The page of matching Observations, with the raw Bundle on `.bundle`.
   */
  async getAllBloodPressures(query: unknown) {
    return await this.medplumService.searchObservations({
      ...buildObservationSearchQuery(query),
      code: BLOOD_PRESSURE_PANEL.code,
    });
  }

  /**
   * Replaces a blood pressure Observation's values.
   * Reads the resource first so the replacement can carry forward the fields
   * a PUT body does not own.
   * @param id - The Medplum-assigned Observation id.
   * @param input - A validated update body.
   * @returns The stored resource at its new version.
   */
  async updateBloodPressure(
    id: string,
    input: UpdateBloodPressureInput
  ): Promise<WithId<Observation>> {
    const existing = await this.medplumService.getObservation(id);

    return await this.medplumService.updateObservation(
      buildUpdatedBloodPressureResource(input, existing)
    );
  }

  /**
   * Applies a partial update to a blood pressure Observation.
   * Always marks the reading "corrected".
   * @param id - The Medplum-assigned Observation id.
   * @param input - A validated patch body.
   * @returns The stored resource at its new version.
   */
  async patchBloodPressure(
    id: string,
    input: PatchBloodPressureInput
  ): Promise<WithId<Observation>> {
    return await this.medplumService.patchObservation(
      id,
      buildBloodPressurePatchOperations(input)
    );
  }

  /**
   * Builds and creates a heart rate Observation.
   * @param input - A validated create body.
   * @returns The created Observation, including its Medplum-assigned id.
   */
  async createHeartRate(
    input: CreateHeartRateInput
  ): Promise<WithId<Observation>> {
    return await this.medplumService.createObservation(
      buildHeartRateResource(input)
    );
  }

  /**
   * Retrieves a heart rate Observation by its Medplum id.
   * @param id - The Medplum-assigned Observation id.
   * @returns The matching Observation resource.
   */
  async getHeartRateById(id: string): Promise<WithId<Observation>> {
    return await this.medplumService.getObservation(id);
  }

  /**
   * Searches heart rate Observations, scoped to the heart rate LOINC code.
   * @param query - The raw req.query object.
   * @returns The page of matching Observations, with the raw Bundle on `.bundle`.
   */
  async getAllHeartRates(query: unknown) {
    return await this.medplumService.searchObservations({
      ...buildObservationSearchQuery(query),
      code: HEART_RATE.code,
    });
  }

  /**
   * Replaces a heart rate Observation's value.
   * @param id - The Medplum-assigned Observation id.
   * @param input - A validated update body.
   * @returns The stored resource at its new version.
   */
  async updateHeartRate(
    id: string,
    input: UpdateHeartRateInput
  ): Promise<WithId<Observation>> {
    const existing = await this.medplumService.getObservation(id);

    return await this.medplumService.updateObservation(
      buildUpdatedHeartRateResource(input, existing)
    );
  }

  /**
   * Applies a partial update to a heart rate Observation.
   * Always marks the reading "corrected".
   * @param id - The Medplum-assigned Observation id.
   * @param input - A validated patch body.
   * @returns The stored resource at its new version.
   */
  async patchHeartRate(
    id: string,
    input: PatchHeartRateInput
  ): Promise<WithId<Observation>> {
    return await this.medplumService.patchObservation(
      id,
      buildHeartRatePatchOperations(input)
    );
  }

  /**
   * Builds and creates a body temperature Observation.
   * @param input - A validated create body.
   * @returns The created Observation, including its Medplum-assigned id.
   */
  async createTemperature(
    input: CreateTemperatureInput
  ): Promise<WithId<Observation>> {
    return await this.medplumService.createObservation(
      buildTemperatureResource(input)
    );
  }

  /**
   * Retrieves a body temperature Observation by its Medplum id.
   * @param id - The Medplum-assigned Observation id.
   * @returns The matching Observation resource.
   */
  async getTemperatureById(id: string): Promise<WithId<Observation>> {
    return await this.medplumService.getObservation(id);
  }

  /**
   * Searches body temperature Observations, scoped to its LOINC code.
   * @param query - The raw req.query object.
   * @returns The page of matching Observations, with the raw Bundle on `.bundle`.
   */
  async getAllTemperatures(query: unknown) {
    return await this.medplumService.searchObservations({
      ...buildObservationSearchQuery(query),
      code: BODY_TEMPERATURE.code,
    });
  }

  /**
   * Replaces a body temperature Observation's value.
   * @param id - The Medplum-assigned Observation id.
   * @param input - A validated update body.
   * @returns The stored resource at its new version.
   */
  async updateTemperature(
    id: string,
    input: UpdateTemperatureInput
  ): Promise<WithId<Observation>> {
    const existing = await this.medplumService.getObservation(id);

    return await this.medplumService.updateObservation(
      buildUpdatedTemperatureResource(input, existing)
    );
  }

  /**
   * Applies a partial update to a body temperature Observation.
   * Always marks the reading "corrected".
   * @param id - The Medplum-assigned Observation id.
   * @param input - A validated patch body.
   * @returns The stored resource at its new version.
   */
  async patchTemperature(
    id: string,
    input: PatchTemperatureInput
  ): Promise<WithId<Observation>> {
    return await this.medplumService.patchObservation(
      id,
      buildTemperaturePatchOperations(input)
    );
  }

  /**
   * Builds and creates a blood glucose Observation.
   * @param input - A validated create body.
   * @returns The created Observation, including its Medplum-assigned id.
   */
  async createBloodGlucose(
    input: CreateBloodGlucoseInput
  ): Promise<WithId<Observation>> {
    return await this.medplumService.createObservation(
      buildBloodGlucoseResource(input)
    );
  }

  /**
   * Retrieves a blood glucose Observation by its Medplum id.
   * @param id - The Medplum-assigned Observation id.
   * @returns The matching Observation resource.
   */
  async getBloodGlucoseById(id: string): Promise<WithId<Observation>> {
    return await this.medplumService.getObservation(id);
  }

  /**
   * Searches blood glucose Observations, scoped to its LOINC code.
   * @param query - The raw req.query object.
   * @returns The page of matching Observations, with the raw Bundle on `.bundle`.
   */
  async getAllBloodGlucoses(query: unknown) {
    return await this.medplumService.searchObservations({
      ...buildObservationSearchQuery(query),
      code: BLOOD_GLUCOSE.code,
    });
  }

  /**
   * Replaces a blood glucose Observation's value.
   * @param id - The Medplum-assigned Observation id.
   * @param input - A validated update body.
   * @returns The stored resource at its new version.
   */
  async updateBloodGlucose(
    id: string,
    input: UpdateBloodGlucoseInput
  ): Promise<WithId<Observation>> {
    const existing = await this.medplumService.getObservation(id);

    return await this.medplumService.updateObservation(
      buildUpdatedBloodGlucoseResource(input, existing)
    );
  }

  /**
   * Applies a partial update to a blood glucose Observation.
   * Always marks the reading "corrected".
   * @param id - The Medplum-assigned Observation id.
   * @param input - A validated patch body.
   * @returns The stored resource at its new version.
   */
  async patchBloodGlucose(
    id: string,
    input: PatchBloodGlucoseInput
  ): Promise<WithId<Observation>> {
    return await this.medplumService.patchObservation(
      id,
      buildBloodGlucosePatchOperations(input)
    );
  }
}
