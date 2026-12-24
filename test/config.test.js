import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig, parseBoolean } from "../src/config.js";

test("parseBoolean handles true and false values", () => {
  assert.equal(parseBoolean("true", false), true);
  assert.equal(parseBoolean("0", true), false);
});

test("parseBoolean throws on invalid value", () => {
  assert.throws(() => parseBoolean("sometimes", true), /Invalid boolean value/);
});

test("loadConfig reads defaults", () => {
  const config = loadConfig({ env: {}, argv: [] });
  assert.equal(config.strategyName, "noop");
  assert.equal(config.once, false);
  assert.equal(config.dryRun, false);
  assert.equal(config.intervalMs, 15000);
  assert.equal(config.maxActionsPerCycle, 25);
  assert.equal(config.telemetryPort, 0);
  assert.equal(config.telemetryId, "");
});

test("loadConfig validates telemetry settings", () => {
  const configured = loadConfig({
    env: { TELEMETRY_PORT: "65535", TELEMETRY_HOST: " 0.0.0.0 ", TELEMETRY_ID: "  primary-keeper  " },
    argv: []
  });

  assert.equal(configured.telemetryPort, 65535);
  assert.equal(configured.telemetryHost, "0.0.0.0");
  assert.equal(configured.telemetryId, "primary-keeper");
  assert.throws(
    () => loadConfig({ env: { TELEMETRY_PORT: "-1" }, argv: [] }),
    /greater than or equal/
  );
  assert.throws(
    () => loadConfig({ env: { TELEMETRY_PORT: "65536" }, argv: [] }),
    /less than or equal/
  );
});

test("loadConfig supports cli overrides", () => {
  const config = loadConfig({
    env: {
      KEEPER_STRATEGY: "noop",
      DRY_RUN: "false",
      KEEPER_INTERVAL_MS: "15000"
    },
    argv: ["--once", "--dry-run", "--strategy=contract-task-template", "--interval-ms=9000"]
  });

  assert.equal(config.once, true);
  assert.equal(config.dryRun, true);
  assert.equal(config.strategyName, "contract-task-template");
  assert.equal(config.intervalMs, 9000);
});

test("loadConfig parses explicit boolean values for --dry-run and --once", () => {
  const enabled = loadConfig({
    env: { DRY_RUN: "false" },
    argv: ["--dry-run=true", "--once=yes"]
  });
  assert.equal(enabled.dryRun, true);
  assert.equal(enabled.once, true);

  const overriddenFalse = loadConfig({
    env: { DRY_RUN: "true" },
    argv: ["--dry-run=false", "--once=0"]
  });
  assert.equal(overriddenFalse.dryRun, false);
  assert.equal(overriddenFalse.once, false);

  const lastWins = loadConfig({
    env: {},
    argv: ["--DRY-RUN", "--dry-run=false"]
  });
  assert.equal(lastWins.dryRun, false);
});

test("loadConfig rejects unknown, mistyped, or malformed CLI arguments", () => {
  for (const argv of [
    ["--dryrun"],
    ["--dry_run"],
    ["--unknown=1"],
    ["--strategy"],
    ["--dry-run", "true"]
  ]) {
    assert.throws(
      () => loadConfig({ env: {}, argv }),
      /Unknown or malformed option|Unexpected argument/
    );
  }

  for (const argv of [
    ["--dry-run="],
    ["--once="],
    ["--strategy="],
    ["--interval-ms="]
  ]) {
    assert.throws(() => loadConfig({ env: {}, argv }), /Missing value/);
  }

  for (const token of ["--dry-run=maybe", "--once=maybe"]) {
    assert.throws(
      () => loadConfig({ env: {}, argv: [token] }),
      (error) =>
        error instanceof Error &&
        error.message.includes(`option "${token}"`) &&
        error.message.includes("Invalid boolean value: maybe") &&
        error.message.includes("Supported options:")
    );
  }
});
