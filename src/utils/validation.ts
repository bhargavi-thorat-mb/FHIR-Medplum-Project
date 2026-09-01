// Domain-agnostic validation helpers shared by every domain's *.service.ts.
// Extracted from the Patient domain when Practitioner needed the same rules.

// FHIR R4 `date` primitive format
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// FHIR date search params may carry a comparison prefix, e.g. birthdate=ge1990-01-01
export const SEARCH_DATE = /^(eq|ne|gt|lt|ge|le|sa|eb|ap)?(\d{4}-\d{2}-\d{2})$/;

// Mirrors Medplum's own DEFAULT_SEARCH_COUNT / DEFAULT_MAX_SEARCH_COUNT
export const DEFAULT_COUNT = 20;
export const MAX_COUNT = 1000;

/** Narrow an unknown field to a non-empty trimmed string. */
export const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

/** True when the string is a real calendar date (rejects 2024-02-31). */
export const isRealDate = (value: string): boolean => {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return false;
  }
  // Round-tripping catches overflowed values that Date silently rolls forward
  return date.toISOString().startsWith(value);
};

// FHIR R4 `dateTime` primitive: a date, optionally with a time + timezone.
// FHIR requires a timezone whenever a time is present.
const FHIR_DATETIME =
  /^(\d{4}-\d{2}-\d{2})(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/;

/**
 * True when the string is a valid FHIR R4 dateTime.
 * Accepts "2026-08-19" or "2026-08-19T09:00:00Z"; rejects a bare time,
 * a missing timezone, and impossible calendar dates.
 */
export const isFhirDateTime = (value: string): boolean => {
  const match = FHIR_DATETIME.exec(value.trim());
  if (!match) {
    return false;
  }
  // Reuse the strict calendar check on the date portion
  return isRealDate(match[1]);
};

/** Today in YYYY-MM-DD, for "not in the future" checks. */
export const today = (): string => new Date().toISOString().slice(0, 10);

/** Reads a query param that must be a single string, not a repeated value. */
export const readSingleParam = (value: unknown): string | undefined => {
  if (value === undefined) {
    return undefined;
  }
  return typeof value === "string" ? value : "";
};

/**
 * Parses a positive-integer query param such as _count or _offset.
 * @returns The parsed number, or NaN when the raw value is not a valid integer.
 */
export const parseIntegerParam = (value: string): number => {
  return /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN;
};

/**
 * Validates the _count / _offset pagination params shared by every list endpoint.
 * @param input - The raw query object.
 * @returns Human-readable error messages; empty array means valid.
 */
export const validatePaginationParams = (
  input: Record<string, unknown>
): string[] => {
  const errors: string[] = [];

  // _count - page size, bounded by Medplum's own maximum
  const count = readSingleParam(input._count);
  if (count !== undefined) {
    const parsed = parseIntegerParam(count);
    if (Number.isNaN(parsed) || parsed < 1) {
      errors.push("_count must be a positive integer");
    } else if (parsed > MAX_COUNT) {
      errors.push(`_count must not exceed ${MAX_COUNT}`);
    }
  }

  // _offset - records to skip
  const offset = readSingleParam(input._offset);
  if (offset !== undefined && Number.isNaN(parseIntegerParam(offset))) {
    errors.push("_offset must be a non-negative integer");
  }

  return errors;
};

/**
 * Applies the shared pagination params to a sanitized search query object.
 * Always sets _count so an empty query can never fetch everything.
 * @param input - The raw query object.
 * @param target - The typed search query being built; mutated in place.
 */
export const applyPaginationParams = (
  input: Record<string, unknown>,
  target: { _count?: number; _offset?: number }
): void => {
  const count = readSingleParam(input._count);
  target._count = count !== undefined ? parseIntegerParam(count) : DEFAULT_COUNT;

  const offset = readSingleParam(input._offset);
  if (offset !== undefined) {
    target._offset = parseIntegerParam(offset);
  }
};

/**
 * Normalizes a reference filter to the "ResourceType/{id}" form Medplum expects.
 * Lets callers pass a bare id or a full reference interchangeably.
 * @param value - The raw filter value.
 * @param resourceType - The type to prefix when the value is a bare id.
 * @returns A "ResourceType/{id}" reference.
 */
export const toReference = (value: string, resourceType: string): string => {
  const trimmed = value.trim();
  return trimmed.includes("/") ? trimmed : `${resourceType}/${trimmed}`;
};
