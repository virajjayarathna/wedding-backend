const { createDefaultPreset } = require("ts-jest");

const tsJestTransformCfg = createDefaultPreset().transform;

/** @type {import("jest").Config} **/
module.exports = {
  testEnvironment: "node",
  transform: {
    ...tsJestTransformCfg,
  },
  // Nest build output (dist/) also contains compiled *.spec.js files —
  // without this they get picked up as a second, stale copy of every test.
  testPathIgnorePatterns: ["/node_modules/", "/dist/"],
};