// ESLint for the Hub. Domain boundaries follow docs/02-architecture/c4-components-hub.md (RNF-24).
import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const element = (type) => ({ to: { element: { type } } });
const allow = (from, ...to) => ({ from: { element: { type: from } }, allow: to.map(element) });

export default tseslint.config(
  { ignores: ['firebase/dist/', 'dev-dist/', 'node_modules/', 'packages/', 'src/contracts/', 'coverage/'] },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.json', './tsconfig.app.json', './tsconfig.sw.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true, argsIgnorePattern: '^_' }],
      // TanStack Router redirects are thrown on purpose.
      '@typescript-eslint/only-throw-error': [
        'error',
        { allow: [{ from: 'package', package: '@tanstack/router-core', name: 'Redirect' }] },
      ],
    },
  },
  {
    files: ['eslint.config.js'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['public/**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.browser, sourceType: 'script' },
  },
  {
    files: ['contracts/codegen/**/*.ts', 'scripts/**/*.ts', 'vite.config.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/sw/**/*.ts'],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/sw/**'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, boundaries },
    settings: {
      'boundaries/elements': [
        { type: 'app', pattern: 'src/app' },
        { type: 'ui', pattern: 'src/components' },
        { type: 'core', pattern: 'src/core' },
        { type: 'contracts', pattern: 'src/contracts' },
        { type: 'domain-shared', pattern: 'src/domain/shared' },
        { type: 'domain-finance', pattern: 'src/domain/finance' },
        { type: 'domain-tech', pattern: 'src/domain/tech' },
        { type: 'domain-backup', pattern: 'src/domain/backup' },
        { type: 'feature-finance', pattern: 'src/features/finance' },
        { type: 'feature-tech', pattern: 'src/features/tech' },
        { type: 'feature-test', pattern: 'src/features/test' },
        { type: 'feature-site', pattern: 'src/features/site' },
        { type: 'feature-backup', pattern: 'src/features/backup' },
        { type: 'feature-audit', pattern: 'src/features/audit' },
      ],
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'boundaries/dependencies': [
        2,
        {
          default: 'disallow',
          policies: [
            allow('app', 'app', 'ui', 'core', 'contracts', 'domain-shared', 'feature-finance', 'feature-tech', 'feature-test', 'feature-site', 'feature-backup', 'feature-audit'),
            allow('ui', 'ui'),
            allow('core', 'core', 'ui', 'contracts', 'domain-shared'),
            allow('contracts', 'contracts'),
            allow('domain-shared', 'domain-shared', 'contracts'),
            allow('domain-finance', 'domain-finance', 'domain-shared', 'contracts'),
            allow('domain-tech', 'domain-tech', 'domain-shared', 'contracts'),
            allow('domain-backup', 'domain-backup', 'domain-shared', 'contracts'),
            allow('feature-finance', 'feature-finance', 'domain-finance', 'domain-shared', 'core', 'ui', 'contracts'),
            allow('feature-tech', 'feature-tech', 'domain-tech', 'domain-shared', 'core', 'ui', 'contracts'),
            allow('feature-test', 'feature-test', 'domain-shared', 'core', 'ui', 'contracts'),
            allow('feature-site', 'feature-site', 'domain-shared', 'core', 'ui', 'contracts'),
            allow('feature-backup', 'feature-backup', 'domain-backup', 'domain-shared', 'core', 'ui', 'contracts'),
            allow('feature-audit', 'feature-audit', 'domain-shared', 'core', 'ui', 'contracts'),
          ],
        },
      ],
    },
  },
  {
    // Domain code is pure TypeScript: no React, no Firebase.
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['react', 'react-*', 'react/*', 'firebase', 'firebase/*', '@firebase/*'] }],
    },
  },
);
