import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Tailwind's own colours, e.g. text-red-700, bg-white or border-[#b83a15].
const OWN_COLOUR = String.raw`/\b(bg|text|border|ring|accent|fill|stroke)-(\[#|white\b|black\b|[a-z]+-\d{2,3}\b)/`;

const NO_OWN_COLOUR = ['Literal[value=PATTERN]', 'TemplateElement[value.raw=PATTERN]'].map((selector) => ({
  selector: selector.replace('PATTERN', OWN_COLOUR),
  message: 'Use a colour name from packages/ui/src/theme.css, or a shared piece such as Badge or ErrorText.',
}));

// Words that people read, written in a page: between tags, as a choice between two, or as a label.
const WORDS = '[value=/[A-Za-zא-ת]{2}/]';
const NO_OWN_TEXT = [
  `JSXText${WORDS}`,
  `JSXElement > JSXExpressionContainer > :matches(ConditionalExpression, LogicalExpression) > Literal${WORDS}`,
  `JSXElement > JSXExpressionContainer > TemplateLiteral > TemplateElement[value.raw=/[A-Za-zא-ת]{2}/]`,
  `JSXAttribute[name.name=/^(aria-label|alt|title|placeholder|label|hint|text|question|detail|confirm|keep)$/] Literal${WORDS}`,
  `JSXAttribute[name.name=/^(aria-label|alt|title|placeholder|label|hint|text|question|detail|confirm|keep)$/] TemplateElement[value.raw=/[A-Za-zא-ת]{2}/]`,
].map((selector) => ({ selector, message: "Texts people read go in the app's src/shared/texts.ts (packages/ui/src/texts.ts for shared pieces)." }));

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
    // Colours and texts each have one place, so the look and the language can change without touching every
    // page. packages/ui follows the same rules.
    files: ['apps/*/src/**/*.tsx', 'packages/ui/src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', ...NO_OWN_COLOUR, ...NO_OWN_TEXT] },
  },
  {
    // Pages for development only, which nobody else sees.
    files: ['apps/*/src/client/dev/**'],
    rules: { 'no-restricted-syntax': ['error', ...NO_OWN_COLOUR] },
  },
  {
    files: ['scripts/**', 'apps/*/scripts/**', '**/*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
]);
