import swaggerJsdoc from "swagger-jsdoc";

/**
 * OpenAPI 3.0 spec, assembled from @swagger JSDoc blocks in the route files.
 *
 * The `apis` glob is deliberately scoped to the Observation domain only.
 * Patient, Practitioner, Encounter and DocumentReference carry no @swagger
 * blocks yet, so widening this glob would silently produce an empty-looking
 * spec for them - documenting those domains is a separate task.
 *
 * The glob is resolved relative to process.cwd(), which is the project root
 * under `npm run dev`. There is no build script today; if one is added, this
 * needs to point at wherever the annotated sources live at runtime.
 */

/**
 * Shared pieces referenced from the route files, defined once here so the
 * four vitals cannot drift apart in how they describe the same envelope.
 */
const components: Record<string, unknown> = {
  securitySchemes: {
    apiKeyAuth: {
      type: "apiKey",
      in: "header",
      name: "x-api-key",
      description:
        "Shared secret guarding every route except the health check and these docs.",
    },
  },

  schemas: {
    ErrorResponse: {
      type: "object",
      required: ["success", "message"],
      description:
        "The failure envelope from utils/response.ts. Exactly one of `errors` or `error` is present: `errors` for validation failures the caller can fix, `error` for a downstream Medplum failure.",
      properties: {
        success: { type: "boolean", example: false },
        message: { type: "string", example: "Validation failed" },
        errors: {
          type: "array",
          items: { type: "string" },
          description: "Validation failures. Present instead of `error`.",
          example: ["value must be between 20 and 300"],
        },
        error: {
          type: "string",
          description:
            "A downstream/Medplum failure message. Present instead of `errors`.",
          example: "Not found",
        },
      },
    },

    ObservationStatus: {
      type: "string",
      description:
        "FHIR observation-status. Optional on create/update (defaults to `final`), and never accepted on PATCH - a patch always forces `corrected`.",
      enum: [
        "registered",
        "preliminary",
        "final",
        "amended",
        "corrected",
        "cancelled",
        "entered-in-error",
        "unknown",
      ],
      example: "final",
    },

    // ---------- request bodies (mirroring observation.types.ts) ----------

    CreateBloodPressureInput: {
      type: "object",
      required: ["patientId", "encounterId", "systolic", "diastolic"],
      description:
        "Carries no code, unit or type field: the route path selects the vital, and LOINC 85354-9 plus the mm[Hg] unit are attached server-side.",
      properties: {
        patientId: { type: "string", example: "7abe8d67-d009-48a1-9400-841e0d83d76e" },
        encounterId: { type: "string", example: "ea35defd-edff-4060-b71f-9fa5a12e8f49" },
        systolic: { type: "number", minimum: 60, maximum: 260, example: 128 },
        diastolic: { type: "number", minimum: 30, maximum: 150, example: 82 },
        effectiveDateTime: {
          type: "string",
          description: "ISO 8601 date or dateTime. Defaults to now when omitted.",
          example: "2026-09-03T08:15:00Z",
        },
        status: { $ref: "#/components/schemas/ObservationStatus" },
      },
    },

    PatchBloodPressureInput: {
      type: "object",
      minProperties: 1,
      description:
        "At least one field required. `status` is rejected as an unsupported field - every successful patch forces status to `corrected`.",
      properties: {
        systolic: { type: "number", minimum: 60, maximum: 260, example: 135 },
        diastolic: { type: "number", minimum: 30, maximum: 150, example: 88 },
        effectiveDateTime: { type: "string", example: "2026-09-03T08:15:00Z" },
      },
    },

    CreateHeartRateInput: {
      type: "object",
      required: ["patientId", "encounterId", "value"],
      description:
        "Carries no code or unit field: LOINC 8867-4 and the /min unit are attached server-side.",
      properties: {
        patientId: { type: "string", example: "7abe8d67-d009-48a1-9400-841e0d83d76e" },
        encounterId: { type: "string", example: "ea35defd-edff-4060-b71f-9fa5a12e8f49" },
        value: {
          type: "number",
          minimum: 20,
          maximum: 300,
          description: "Beats per minute.",
          example: 72,
        },
        effectiveDateTime: {
          type: "string",
          description: "ISO 8601 date or dateTime. Defaults to now when omitted.",
          example: "2026-09-03T08:15:00Z",
        },
        status: { $ref: "#/components/schemas/ObservationStatus" },
      },
    },

    PatchHeartRateInput: {
      type: "object",
      minProperties: 1,
      description:
        "At least one field required. `status` is rejected as an unsupported field - every successful patch forces status to `corrected`.",
      properties: {
        value: { type: "number", minimum: 20, maximum: 300, example: 88 },
        effectiveDateTime: { type: "string", example: "2026-09-03T08:15:00Z" },
      },
    },

    CreateTemperatureInput: {
      type: "object",
      required: ["patientId", "encounterId", "value"],
      description:
        "Carries no code or unit field: LOINC 8310-5 and the Cel unit are attached server-side. Degrees Celsius only - a Fahrenheit value is rejected by the 25-45 range.",
      properties: {
        patientId: { type: "string", example: "7abe8d67-d009-48a1-9400-841e0d83d76e" },
        encounterId: { type: "string", example: "ea35defd-edff-4060-b71f-9fa5a12e8f49" },
        value: {
          type: "number",
          minimum: 25,
          maximum: 45,
          description: "Degrees Celsius.",
          example: 37.2,
        },
        effectiveDateTime: {
          type: "string",
          description: "ISO 8601 date or dateTime. Defaults to now when omitted.",
          example: "2026-09-03T08:15:00Z",
        },
        status: { $ref: "#/components/schemas/ObservationStatus" },
      },
    },

    PatchTemperatureInput: {
      type: "object",
      minProperties: 1,
      description:
        "At least one field required. `status` is rejected as an unsupported field - every successful patch forces status to `corrected`.",
      properties: {
        value: { type: "number", minimum: 25, maximum: 45, example: 38.4 },
        effectiveDateTime: { type: "string", example: "2026-09-03T08:15:00Z" },
      },
    },

    CreateBloodGlucoseInput: {
      type: "object",
      required: ["patientId", "encounterId", "value"],
      description:
        "Carries no code or unit field: LOINC 2339-0 and the mg/dL unit are attached server-side. mg/dL only - an mmol/L value is rejected by the 20-600 range.",
      properties: {
        patientId: { type: "string", example: "7abe8d67-d009-48a1-9400-841e0d83d76e" },
        encounterId: { type: "string", example: "ea35defd-edff-4060-b71f-9fa5a12e8f49" },
        value: {
          type: "number",
          minimum: 20,
          maximum: 600,
          description: "Milligrams per decilitre.",
          example: 110,
        },
        effectiveDateTime: {
          type: "string",
          description: "ISO 8601 date or dateTime. Defaults to now when omitted.",
          example: "2026-09-03T08:15:00Z",
        },
        status: { $ref: "#/components/schemas/ObservationStatus" },
      },
    },

    PatchBloodGlucoseInput: {
      type: "object",
      minProperties: 1,
      description:
        "At least one field required. `status` is rejected as an unsupported field - every successful patch forces status to `corrected`.",
      properties: {
        value: { type: "number", minimum: 20, maximum: 600, example: 142 },
        effectiveDateTime: { type: "string", example: "2026-09-03T08:15:00Z" },
      },
    },

    // ---------- stored resources, as actually returned ----------

    Quantity: {
      type: "object",
      properties: {
        value: { type: "number", example: 72 },
        unit: { type: "string", example: "beats/minute" },
        system: { type: "string", example: "http://unitsofmeasure.org" },
        code: { type: "string", example: "/min" },
      },
    },

    SingleValueObservation: {
      type: "object",
      description:
        "A FHIR R4 Observation with the reading on valueQuantity. No `component` array - that is blood pressure only.",
      properties: {
        resourceType: { type: "string", example: "Observation" },
        id: { type: "string", example: "23e8c5e8-4c3d-4c6f-a0f5-dcd3d2ee7b42" },
        status: { $ref: "#/components/schemas/ObservationStatus" },
        category: {
          type: "array",
          items: { type: "object" },
          example: [
            {
              coding: [
                {
                  system:
                    "http://terminology.hl7.org/CodeSystem/observation-category",
                  code: "vital-signs",
                  display: "Vital Signs",
                },
              ],
            },
          ],
        },
        code: {
          type: "object",
          example: {
            coding: [
              {
                system: "http://loinc.org",
                code: "8867-4",
                display: "Heart rate",
              },
            ],
            text: "Heart rate",
          },
        },
        subject: {
          type: "object",
          example: { reference: "Patient/7abe8d67-d009-48a1-9400-841e0d83d76e" },
        },
        encounter: {
          type: "object",
          example: {
            reference: "Encounter/ea35defd-edff-4060-b71f-9fa5a12e8f49",
          },
        },
        effectiveDateTime: { type: "string", example: "2026-09-03T08:15:00Z" },
        valueQuantity: { $ref: "#/components/schemas/Quantity" },
      },
    },

    BloodPressureObservation: {
      type: "object",
      description:
        "A FHIR R4 Observation panel. The two readings live in `component` - systolic at index 0, diastolic at index 1 - and there is no top-level valueQuantity.",
      properties: {
        resourceType: { type: "string", example: "Observation" },
        id: { type: "string", example: "c319565b-da3c-4803-8c6c-19f72cc60c91" },
        status: { $ref: "#/components/schemas/ObservationStatus" },
        category: {
          type: "array",
          items: { type: "object" },
          example: [
            {
              coding: [
                {
                  system:
                    "http://terminology.hl7.org/CodeSystem/observation-category",
                  code: "vital-signs",
                  display: "Vital Signs",
                },
              ],
            },
          ],
        },
        code: {
          type: "object",
          example: {
            coding: [
              {
                system: "http://loinc.org",
                code: "85354-9",
                display: "Blood pressure panel",
              },
            ],
            text: "Blood pressure panel",
          },
        },
        subject: {
          type: "object",
          example: { reference: "Patient/7abe8d67-d009-48a1-9400-841e0d83d76e" },
        },
        encounter: {
          type: "object",
          example: {
            reference: "Encounter/ea35defd-edff-4060-b71f-9fa5a12e8f49",
          },
        },
        effectiveDateTime: { type: "string", example: "2026-09-03T08:15:00Z" },
        component: {
          type: "array",
          items: { type: "object" },
          example: [
            {
              code: {
                coding: [
                  {
                    system: "http://loinc.org",
                    code: "8480-6",
                    display: "Systolic blood pressure",
                  },
                ],
                text: "Systolic blood pressure",
              },
              valueQuantity: {
                value: 128,
                unit: "mmHg",
                system: "http://unitsofmeasure.org",
                code: "mm[Hg]",
              },
            },
            {
              code: {
                coding: [
                  {
                    system: "http://loinc.org",
                    code: "8462-4",
                    display: "Diastolic blood pressure",
                  },
                ],
                text: "Diastolic blood pressure",
              },
              valueQuantity: {
                value: 82,
                unit: "mmHg",
                system: "http://unitsofmeasure.org",
                code: "mm[Hg]",
              },
            },
          ],
        },
      },
    },

    // ---------- success envelopes ----------

    SingleValueObservationResponse: {
      type: "object",
      properties: {
        success: { type: "boolean", example: true },
        message: { type: "string", example: "Heart rate retrieved successfully" },
        data: { $ref: "#/components/schemas/SingleValueObservation" },
      },
    },

    SingleValueObservationListResponse: {
      type: "object",
      description:
        "`total` counts every match; `count` counts this page. Always 200 with an empty array when nothing matches - never 404.",
      properties: {
        success: { type: "boolean", example: true },
        message: {
          type: "string",
          example: "Heart rate readings retrieved successfully",
        },
        total: { type: "integer", example: 12 },
        count: { type: "integer", example: 12 },
        data: {
          type: "array",
          items: { $ref: "#/components/schemas/SingleValueObservation" },
        },
      },
    },

    BloodPressureObservationResponse: {
      type: "object",
      properties: {
        success: { type: "boolean", example: true },
        message: {
          type: "string",
          example: "Blood pressure retrieved successfully",
        },
        data: { $ref: "#/components/schemas/BloodPressureObservation" },
      },
    },

    BloodPressureObservationListResponse: {
      type: "object",
      description:
        "`total` counts every match; `count` counts this page. Always 200 with an empty array when nothing matches - never 404.",
      properties: {
        success: { type: "boolean", example: true },
        message: {
          type: "string",
          example: "Blood pressure readings retrieved successfully",
        },
        total: { type: "integer", example: 12 },
        count: { type: "integer", example: 12 },
        data: {
          type: "array",
          items: { $ref: "#/components/schemas/BloodPressureObservation" },
        },
      },
    },
  },

  // Declared once so all twenty operations describe the same query contract.
  parameters: {
    ObservationIdPath: {
      name: "id",
      in: "path",
      required: true,
      description: "The Medplum-assigned Observation id.",
      schema: { type: "string" },
    },
    PatientQuery: {
      name: "patient",
      in: "query",
      required: false,
      description: 'A bare Patient id or a full "Patient/{id}" reference.',
      schema: { type: "string" },
    },
    EncounterQuery: {
      name: "encounter",
      in: "query",
      required: false,
      description: 'A bare Encounter id or a full "Encounter/{id}" reference.',
      schema: { type: "string" },
    },
    StartDateQuery: {
      name: "startDate",
      in: "query",
      required: false,
      description:
        "Inclusive lower bound on effectiveDateTime. ISO 8601 date or dateTime.",
      schema: { type: "string", example: "2026-01-01" },
    },
    EndDateQuery: {
      name: "endDate",
      in: "query",
      required: false,
      description:
        "Inclusive upper bound on effectiveDateTime. Must not be before startDate.",
      schema: { type: "string", example: "2026-12-31" },
    },
    CountQuery: {
      name: "_count",
      in: "query",
      required: false,
      description: "Page size. Defaults to 20 when omitted.",
      schema: { type: "integer", minimum: 1, maximum: 1000, example: 20 },
    },
    OffsetQuery: {
      name: "_offset",
      in: "query",
      required: false,
      description: "Records to skip.",
      schema: { type: "integer", minimum: 0, example: 0 },
    },
  },

  // Every failure route through sendError, so they all share one schema.
  responses: {
    BadRequest: {
      description: "Validation failed - see `errors` for the specific fields.",
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/ErrorResponse" },
        },
      },
    },
    Unauthorized: {
      description: "Missing or invalid x-api-key header.",
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/ErrorResponse" },
        },
      },
    },
    NotFound: {
      description: "No Observation exists with that id.",
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/ErrorResponse" },
        },
      },
    },
    TooManyRequests: {
      description:
        "Rate limit exceeded - either the combined 40/min Observation cap or the global 100/min cap.",
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/ErrorResponse" },
        },
      },
    },
    InternalServerError: {
      description: "An unexpected or downstream Medplum failure.",
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/ErrorResponse" },
        },
      },
    },
  },
};

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Healthcare Backend API - Observation",
      version: "1.0.0",
      description:
        "Vital signs recorded as FHIR R4 Observations via Medplum. Each vital lives under its own path segment - the route alone selects the vital, and its LOINC code and UCUM unit are attached server-side, so no request body ever carries a code, unit or type field.",
    },
    components,
    // Applied to every operation; the docs UI itself is unauthenticated.
    security: [{ apiKeyAuth: [] }],
  },
  apis: ["src/domains/observation/*.routes.ts"],
};

export const swaggerSpec = swaggerJsdoc(options);
