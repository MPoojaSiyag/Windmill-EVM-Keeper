const TRUE_VALUES = new Set(["1", "true", "yes", "y", "on"]);
const FALSE_VALUES = new Set(["0", "false", "no", "n", "off"]);
const LOG_LEVELS = new Set(["debug", "info", "warn", "error"]);
const BOOLEAN_FLAGS = new Set(["once", "dry-run"]);
const VALUE_OPTIONS = new Set(["strategy", "interval-ms"]);
const CLI_USAGE =
  "Supported options: --once[=true|false], --dry-run[=true|false], --strategy=<name>, --interval-ms=<ms>";

/**
 * Parses and validates CLI flags and key=value options.
 * @param {string[]} argv
 * @returns {{ flags: Map<string, boolean>; values: Map<string, string> }}
 */
function parseCliArgs(argv) {
  /** @type {Map<string, boolean>} */
  const flags = new Map();
  /** @type {Map<string, string>} */
  const values = new Map();

  for (const token of argv) {
    if (!token.startsWith("--")) {
      throw new Error(`Unexpected argument "${token}". ${CLI_USAGE}`);
    }

    const content = token.slice(2);
    const separatorIndex = content.indexOf("=");
    const key = (
      separatorIndex === -1 ? content : content.slice(0, separatorIndex)
    ).toLowerCase();
    const rawValue =
      separatorIndex === -1
        ? undefined
        : content.slice(separatorIndex + 1).trim();

    if (BOOLEAN_FLAGS.has(key)) {
      if (rawValue === "") {
        throw new Error(`Missing value for option "${token}". ${CLI_USAGE}`);
      }
      if (rawValue === undefined) {
        flags.set(key, true);
        continue;
      }
      try {
        flags.set(key, parseBoolean(rawValue, false));
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(
          `Invalid value for option "${token}". ${reason}. ${CLI_USAGE}`,
          { cause: error }
        );
      }
      continue;
    }

    if (VALUE_OPTIONS.has(key) && rawValue !== undefined) {
      if (rawValue === "") {
        throw new Error(`Missing value for option "${token}". ${CLI_USAGE}`);
      }
      values.set(key, rawValue);
      continue;
    }

    throw new Error(`Unknown or malformed option "${token}". ${CLI_USAGE}`);
  }

  return { flags, values };
}

/**
 * @param {unknown} value
 * @param {boolean} fallback
 * @returns {boolean}
 */
export function parseBoolean(value, fallback) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const normalized = String(value).trim().toLowerCase();
  if (TRUE_VALUES.has(normalized)) {
    return true;
  }

  if (FALSE_VALUES.has(normalized)) {
    return false;
  }

  throw new Error(`Invalid boolean value: ${value}`);
}

/**
 * @param {unknown} value
 * @param {number} fallback
 * @param {{ min: number; max?: number; variable: string }} options
 * @returns {number}
 */
export function parseInteger(value, fallback, { min, max, variable }) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw new Error(`${variable} must be an integer. Received: ${value}`);
  }

  if (parsed < min) {
    throw new Error(
      `${variable} must be greater than or equal to ${min}. Received: ${value}`
    );
  }

  if (max !== undefined && parsed > max) {
    throw new Error(
      `${variable} must be less than or equal to ${max}. Received: ${value}`
    );
  }

  return parsed;
}

/**
 * @param {string | undefined | null} value
 * @returns {bigint | null}
 */
function parseChainId(value) {
  if (!value) {
    return null;
  }

  try {
    return BigInt(value.trim());
  } catch {
    throw new Error(`EXPECTED_CHAIN_ID must be a valid integer: ${value}`);
  }
}

export function loadConfig({
  env = process.env,
  argv = process.argv.slice(2)
} = {}) {
  const { flags, values } = parseCliArgs(argv);

  const strategyName = (
    values.get("strategy") ??
    env.KEEPER_STRATEGY ??
    "noop"
  )
    .trim()
    .toLowerCase();

  if (!strategyName) {
    throw new Error("KEEPER_STRATEGY cannot be empty.");
  }

  const intervalMs = parseInteger(
    values.get("interval-ms") ?? env.KEEPER_INTERVAL_MS,
    15000,
    { min: 1000, variable: "KEEPER_INTERVAL_MS" }
  );

  const maxActionsPerCycle = parseInteger(env.MAX_ACTIONS_PER_CYCLE, 25, {
    min: 1,
    variable: "MAX_ACTIONS_PER_CYCLE"
  });

  const txConfirmations = parseInteger(env.TX_CONFIRMATIONS, 1, {
    min: 0,
    variable: "TX_CONFIRMATIONS"
  });

  const telemetryPort = parseInteger(env.TELEMETRY_PORT, 0, {
    min: 0,
    max: 65535,
    variable: "TELEMETRY_PORT"
  });

  const logLevel = (env.LOG_LEVEL ?? "info").trim().toLowerCase();
  if (!LOG_LEVELS.has(logLevel)) {
    throw new Error(
      `LOG_LEVEL must be one of: ${Array.from(LOG_LEVELS).join(", ")}`
    );
  }

  return {
    once: flags.get("once") ?? false,
    dryRun: flags.get("dry-run") ?? parseBoolean(env.DRY_RUN, false),
    strategyName,
    rpcUrl: (env.RPC_URL ?? "http://127.0.0.1:8545").trim(),
    expectedChainId: parseChainId(env.EXPECTED_CHAIN_ID),
    privateKey: (env.PRIVATE_KEY ?? "").trim(),
    contractAddress: (env.CONTRACT_ADDRESS ?? "").trim(),
    intervalMs,
    maxActionsPerCycle,
    txConfirmations,
    logLevel,
    telemetryPort,
    telemetryHost: (env.TELEMETRY_HOST ?? "127.0.0.1").trim() || "127.0.0.1",
    telemetryId: (env.TELEMETRY_ID ?? "").trim()
  };
}
