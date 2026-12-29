import { resolve } from 'node:path'
import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
import ts from 'typescript-eslint'
import { layers } from './build/layers.js'

const HTML = 'Text is never put in as HTML: a model or a conversation may have written it. Give it to React as text; a drawing goes through DOMPurify first.'

const BROWSER = ['document', 'window', 'matchMedia', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'IntersectionObserver', 'ResizeObserver', 'getComputedStyle', 'location', 'navigator', 'CSS', 'console', 'URL']

export default ts.config(
  { ignores: ['dist', 'node_modules'] },
  js.configs.recommended,
  ts.configs.recommended,
  hooks.configs.flat.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { lector: { rules: { layers: layers(resolve(import.meta.dirname, 'src')) } } },
    rules: {
      'lector/layers': 'error',
      /* small enough to be read whole, and to be changed line by line */
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-len': ['error', { code: 180, ignoreStrings: true, ignoreTemplateLiterals: true, ignoreRegExpLiterals: true }],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-syntax': [
        'error',
        { selector: 'JSXAttribute[name.name="dangerouslySetInnerHTML"]', message: HTML },
        { selector: 'AssignmentExpression[left.property.name=/^(innerHTML|outerHTML|srcdoc)$/]', message: HTML },
        { selector: 'CallExpression[callee.property.name=/^(insertAdjacentHTML|setHTMLUnsafe|createContextualFragment)$/]', message: HTML },
        { selector: 'CallExpression[callee.object.name="document"][callee.property.name="write"]', message: HTML },
      ],
    },
  },
  {
    /* the questions to a model and the drawings: plain scripts in modules, which have no types of their own (src/shared/engines/deck.d.ts gives them) */
    files: ['deck/**/*.js'],
    languageOptions: { globals: Object.fromEntries(BROWSER.map((name) => [name, 'readonly'])) },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { caughtErrors: 'none', args: 'none', ignoreRestSiblings: true }],
      '@typescript-eslint/no-unused-expressions': 'off',
      'no-cond-assign': 'off', 'no-useless-escape': 'off', 'no-useless-assignment': 'off', 'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
)
