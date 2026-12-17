/* eslint-env node */
require('@rushstack/eslint-patch/modern-module-resolution');

// imports go one way, as in the API: shared ← api ← user ← search ← chat, syllabus ← views,
// layouts, userDataResets. learn stands alone. each folder lists what it may not import; import
// other folders with `@/`
const TOP = ['@/views/**', '@/layouts/**', '@/App.vue', '@/router/**', '@/userDataResets'];
const FEATURES = ['@/features/**'];
const forbid = (group, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ group, message }] }]
});

module.exports = {
  root: true,
  extends: [
    'plugin:vue/vue3-essential',
    'eslint:recommended',
    '@vue/eslint-config-typescript',
    '@vue/eslint-config-prettier/skip-formatting'
  ],
  parserOptions: {
    ecmaVersion: 'latest'
  },
  rules: {
    '@typescript-eslint/no-unused-vars': 'error'
  },
  overrides: [
    {
      files: ['src/api/**'],
      rules: forbid(
        [...TOP, ...FEATURES, '@/stores/**', '@/components/**', '@/composables/**'],
        'src/api is the lowest layer: it never imports stores, components or features.'
      )
    },
    {
      files: ['src/components/**', 'src/composables/**', 'src/utils/**', 'src/stores/**'],
      rules: forbid(
        [...TOP, ...FEATURES],
        'Shared code never imports a feature: move the file into the feature that needs it.'
      )
    },
    {
      files: ['src/features/user/**'],
      rules: forbid(
        [
          ...TOP,
          '@/features/search/**',
          '@/features/chat/**',
          '@/features/syllabus/**',
          '@/features/learn/**'
        ],
        'user is the lowest feature: search, chat and syllabus import it, not the other way.'
      )
    },
    {
      files: ['src/features/search/**'],
      rules: forbid(
        [...TOP, '@/features/chat/**', '@/features/syllabus/**', '@/features/learn/**'],
        'search sits below chat and syllabus: they import it, not the other way.'
      )
    },
    {
      files: ['src/features/chat/**'],
      rules: forbid(
        [...TOP, '@/features/syllabus/**', '@/features/learn/**'],
        'chat and syllabus never import each other, nor learn.'
      )
    },
    {
      files: ['src/features/syllabus/**'],
      rules: forbid(
        [...TOP, '@/features/chat/**', '@/features/learn/**'],
        'chat and syllabus never import each other, nor learn.'
      )
    },
    {
      files: ['src/features/learn/**'],
      rules: forbid(
        [
          ...TOP,
          '@/features/user/**',
          '@/features/search/**',
          '@/features/chat/**',
          '@/features/syllabus/**'
        ],
        'learn stands alone: it only imports shared code.'
      )
    }
  ]
};
