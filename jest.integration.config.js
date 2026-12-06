/**
 * Testes de integração com o Supabase local (Docker). Rodam em ambiente
 * Node, separados dos testes unitários (`npm test`).
 */
module.exports = {
  preset: 'jest-expo/node',
  testMatch: ['<rootDir>/tests/integration/**/*.int.test.ts'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testTimeout: 30000,
};
