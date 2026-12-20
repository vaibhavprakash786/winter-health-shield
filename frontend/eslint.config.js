import js from '@eslint/js'
import ts from 'typescript-eslint'
import hooks from 'eslint-plugin-react-hooks'

export default [
  { ignores: ['.venv/**', 'dist/**', 'dist-cloud/**', 'coverage/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { files: ['src/**/*.tsx'], ...hooks.configs.flat.recommended },
]
