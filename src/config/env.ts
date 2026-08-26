import dotenv from "dotenv";

// Owned here so every entry point gets a loaded environment. dotenv does not
// override already-set vars, so repeat calls elsewhere stay harmless.
dotenv.config();

/** The validated, typed environment. */
export interface AppEnv {
  PORT: number;
  MEDPLUM_BASE_URL: string;
  MEDPLUM_CLIENT_ID: string;
  MEDPLUM_CLIENT_SECRET: string;
  API_KEY: string;
}

/** Reads a required variable, collecting a message instead of throwing. */
const requireVar = (name: string, errors: string[]): string => {
  const value = process.env[name];
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push(`${name} is required but missing or empty`);
    return "";
  }
  return value.trim();
};

/**
 * Validates every required variable and returns the typed environment.
 *
 * All problems are collected and reported together, so a misconfigured
 * deployment surfaces every fault in one go rather than one per restart.
 * @returns The validated environment.
 * @throws Error listing every invalid or missing variable.
 */
export const loadEnv = (): AppEnv => {
  const errors: string[] = [];

  const rawPort = requireVar("PORT", errors);
  const baseUrl = requireVar("MEDPLUM_BASE_URL", errors);
  const clientId = requireVar("MEDPLUM_CLIENT_ID", errors);
  const clientSecret = requireVar("MEDPLUM_CLIENT_SECRET", errors);
  const apiKey = requireVar("API_KEY", errors);

  // PORT must be a usable TCP port
  const port = Number(rawPort);
  if (rawPort && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    errors.push(`PORT must be an integer between 1 and 65535 (got "${rawPort}")`);
  }

  // A malformed base URL previously fell through to Medplum's hosted API,
  // silently writing to the wrong server. Reject it at boot instead.
  if (baseUrl) {
    let parsed: URL | undefined;
    try {
      parsed = new URL(baseUrl);
    } catch {
      errors.push(
        `MEDPLUM_BASE_URL must be a valid absolute URL (got "${baseUrl}")`
      );
    }
    if (parsed && parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      errors.push(
        `MEDPLUM_BASE_URL must use http or https (got "${parsed.protocol}")`
      );
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Invalid environment configuration:\n  - ${errors.join("\n  - ")}\n` +
        `Check your .env file against .env.example.`
    );
  }

  return {
    PORT: port,
    MEDPLUM_BASE_URL: baseUrl,
    MEDPLUM_CLIENT_ID: clientId,
    MEDPLUM_CLIENT_SECRET: clientSecret,
    API_KEY: apiKey,
  };
};

/**
 * The validated environment, evaluated at import time so a bad configuration
 * fails on boot rather than on the first request that happens to need it.
 */
export const env: AppEnv = loadEnv();
