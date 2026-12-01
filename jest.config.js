module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/__tests__/**/*.test.ts?(x)'],
  clearMocks: true,
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/__tests__/**',
    '!src/types/**/*.generated.ts',
  ],
  coverageReporters: ['text-summary', 'html', 'lcov', 'json-summary'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
};
