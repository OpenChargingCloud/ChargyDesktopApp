import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir:       '.',
    testMatch:     '**/*.spec.ts',
    timeout:       60_000,
    expect: {
        timeout: 15_000
    },
    // Electron launches real Chromium/Node processes; serial workers avoid
    // resource contention on Windows and Linux CI runners.
    workers:       1,
    fullyParallel: false,
    forbidOnly:    process.env['CI'] === 'true',
    retries:       process.env['CI'] === 'true' ? 1 : 0,
    reporter:      process.env['CI'] === 'true'
                       ? [ [ 'list' ], [ 'junit', { outputFile: '../../artifacts/e2e-junit.xml' } ] ]
                       : [ [ 'list' ] ],
    outputDir:     '../../test-results'
});
