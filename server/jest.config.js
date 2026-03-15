// Jest config for ESM + mongodb-memory-server
export default {
  testEnvironment: "node",
  transform: {},                      // no transform needed — Node handles ESM natively
  extensionsToTreatAsEsm: [".js"],
  moduleNameMapper: { "^(\\.{1,2}/.*)\\.js$": "$1" },
  testMatch: ["**/__tests__/**/*.test.js"],
  forceExit: true,
  detectOpenHandles: true,
  testTimeout: 30000,                 // allow time for in-memory MongoDB to spin up
};
