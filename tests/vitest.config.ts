import { defineConfig, configDefaults } from 'vitest/config'

export default defineConfig({
  resolve: {
    extensions: ['.ts', '.tsx', '.mts', '.cts', '.mjs', '.js', '.jsx', '.json'],
  },
  ssr: {
    // DOM v3 ships ESM with extensionless internal imports; let Vite resolve them.
    noExternal: [/^@oozcitak\//],
  },
  test: {
    environment: 'node',
    globals: false,
    // QR-code verification loads parsers lazily and can exceed Vitest's 5 s default on Windows.
    testTimeout: 30_000,
    include: [
      ...configDefaults.include,
      '**/*.{test,tests,specs}.?(c|m)[jt]s?(x)',
    ],
    exclude: [
      ...configDefaults.exclude,
      '**/e2e/**',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      reportsDirectory: './coverage',
      include: [
        'src/mainSecurity.cjs',
        'src/liveLinkNetworkSecurity.cjs',
        'src/liveLinkPolling.cjs',
        'src/httpApi.cjs',
        'src/cliArguments.cjs',
        'src/apiKeys.cjs',
        'src/buildFlags.cjs',
        'src/verificationService.cjs',
        'src/outputFormats.cjs',
        'src/ts/domHelpers.ts',
        'src/ts/i18nFormatting.ts',
        'src/ts/packageMetadata.ts',
        'src/ts/privacySettings.ts',
      ],
      thresholds: {
        'src/mainSecurity.cjs':            { branches: 90 },
        'src/liveLinkNetworkSecurity.cjs': { branches: 85 },
        'src/liveLinkPolling.cjs':         { branches: 85 },
        'src/buildFlags.cjs':              { branches: 85 },
        'src/verificationService.cjs':     { branches: 90 },
        'src/cliArguments.cjs':            { branches: 80 },
        'src/outputFormats.cjs':           { branches: 65 },
        'src/apiKeys.cjs':                 { branches: 62 },
        'src/httpApi.cjs':                 { branches: 62 },
        'src/ts/domHelpers.ts':            { branches: 75 },
        'src/ts/i18nFormatting.ts':        { branches: 95 },
        'src/ts/packageMetadata.ts':       { branches: 95 },
        'src/ts/privacySettings.ts':       { branches: 95 },
      },
    },
    restoreMocks: true,
  },
})
