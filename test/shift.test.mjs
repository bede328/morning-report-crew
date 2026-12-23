import assert from "node:assert/strict";
import test from "node:test";
import { parseArgs } from "../src/shift.mjs";

// 1. Defaults


test('parseArgs returns defaults with no args', () => {
  const args = parseArgs([]);
  assert.match(args.run, /^night-\d{4}-\d{2}-\d{2}$/);
  assert.equal(args.target, ".");
  assert.equal(args.cycles, 13);
  assert.equal(args.intervalMinutes, 30);
  assert.ok(!args.help);
});

test('parseArgs parses explicit flags', () => {
  const args = parseArgs(["start", "--run", "night-2", "--target", "alpha", "--cycles", "5", "--interval-minutes", "2"]);
  assert.deepEqual(args, { run: "night-2", target: "alpha", cycles: 5, intervalMinutes: 2 });
});

// 2. --help & -h detected

test('parseArgs with --help', () => {
  const args = parseArgs(["--help"]);
  assert.equal(args.help, true);
});

test('parseArgs with -h', () => {
  const args = parseArgs(["-h"]);
  assert.equal(args.help, true);
});

// 3. Invalid --cycles

test('parseArgs throws for invalid --cycles (negative)', () => {
  assert.throws(() => parseArgs(["--cycles", "-2"]), /--cycles must be a positive integer/);
});

test('parseArgs throws for non-integer --cycles', () => {
  assert.throws(() => parseArgs(["--cycles", "abc"]), /--cycles must be a positive integer/);
});

// 4. Invalid --interval-minutes

test('parseArgs throws for invalid --interval-minutes (negative)', () => {
  assert.throws(() => parseArgs(["--interval-minutes", "-1"]), /--interval-minutes must be a number >= 0/);
});

test('parseArgs throws for invalid --interval-minutes (NaN)', () => {
  assert.throws(() => parseArgs(["--interval-minutes", "xyz"]), /--interval-minutes must be a number >= 0/);
});

// 5. Missing values

test('parseArgs throws for missing value --run', () => {
  assert.throws(() => parseArgs(["--run"]), /Missing value for --run/);
});

test('parseArgs throws for missing value --target', () => {
  assert.throws(() => parseArgs(["--target"]), /Missing value for --target/);
});

test('parseArgs throws for missing value --cycles', () => {
  assert.throws(() => parseArgs(["--cycles"]), /Missing value for --cycles/);
});

test('parseArgs throws for missing value --interval-minutes', () => {
  assert.throws(() => parseArgs(["--interval-minutes"]), /Missing value for --interval-minutes/);
});

// 6. Unknown argument

test('parseArgs throws for unknown flag', () => {
  assert.throws(() => parseArgs(["--foo"]), /Unknown argument: --foo/);
});
