/** Research-data suites: require the full local research workspace (npm run test:research). */
const base = require('./jest.config');

/** @type {import('jest').Config} */
module.exports = {
  ...base,
  testRegex: '.*\\.research-data\\.spec\\.ts$',
  testPathIgnorePatterns: ['/node_modules/'],
};
