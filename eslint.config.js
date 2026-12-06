// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'public/ocr/*', 'node_modules/*', 'src/types/database.ts'],
  },
  {
    // O app nunca pode importar utilitários de teste (ex.: gerador de placas fictícias).
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/tests/**', 'tests/*'], message: 'Utilitários de teste não podem ser usados no app.' },
          ],
        },
      ],
    },
  },
]);
