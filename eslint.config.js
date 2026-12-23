import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Tailwind's own colours, e.g. text-red-700, bg-white or border-[#b83a15].
const OWN_COLOUR = String.raw`/\b(bg|text|border|ring|accent|fill|stroke)-(\[#|white\b|black\b|[a-z]+-\d{2,3}\b)/`;

export default defineConfig([
  globalIgnores(['**/dist/', '**/.wrangler/', '**/worker-configuration.d.ts']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.tsx'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    // Pages take their colours from packages/ui (theme.css and the shared pieces), so the look can change
    // in one place.
    files: ['apps/*/src/**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...['Literal[value=PATTERN]', 'TemplateElement[value.raw=PATTERN]'].map((selector) => ({
          selector: selector.replace('PATTERN', OWN_COLOUR),
          message: 'Use a colour name from packages/ui/src/theme.css, or a shared piece such as Badge or ErrorText.',
        })),
      ],
    },
  },
  {
    files: ['scripts/**', 'apps/*/scripts/**', '**/*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
]);
