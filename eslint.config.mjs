import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', 'out/**', 'build/**', 'extension/dist/**', 'next-env.d.ts', 'docs/**', 'src/types/database.ts', 'public/pdf.worker.min.mjs', 'public/pdfjs/**']),
]);
