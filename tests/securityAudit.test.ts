import { execFileSync }                        from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir }                                from 'node:os';
import { join, relative, resolve }               from 'node:path';
import { fileURLToPath }                         from 'node:url';
import { describe, expect, test }                from 'vitest';

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const srcRoot  = join(repoRoot, 'src');

function collectSourceFiles(directory: string, extensions: readonly string[]): string[] {
    const files: string[] = [];
    for (const entry of readdirSync(directory)) {
        if (entry === 'build' || entry === 'node_modules')
            continue;
        const fullPath = join(directory, entry);
        const info     = statSync(fullPath);
        if (info.isDirectory()) {
            files.push(...collectSourceFiles(fullPath, extensions));
            continue;
        }
        if (extensions.some(ext => entry.endsWith(ext)))
            files.push(fullPath);
    }
    return files;
}

/**
 * Strip single-line comments, multi-line comments and string literals only when
 * checking code-level sinks, while preserving source code identifiers and calls.
 */
function stripComments(source: string): string {
    return source
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:\\])\/\/[^\r\n]*/g, '$1');
}

interface PackageJsonFile {
    readonly name:         string;
    readonly version:      string;
    readonly dependencies: Readonly<Record<string, string>>;
}

interface PackageLockEntry {
    readonly version?:   string;
    readonly resolved?:  string;
    readonly integrity?: string;
    readonly link?:      boolean;
}

interface PackageLockFile {
    readonly packages?: Readonly<Record<string, PackageLockEntry>>;
}

interface SbomHash {
    readonly alg:     string;
    readonly content: string;
}

interface SbomExternalReference {
    readonly type?:   string;
    readonly url?:    string;
    readonly hashes?: readonly SbomHash[];
}

interface SbomComponent {
    readonly type?:               string;
    readonly name?:               string;
    readonly group?:              string;
    readonly version?:            string;
    readonly purl?:               string;
    readonly 'bom-ref'?:          string;
    readonly externalReferences?: readonly SbomExternalReference[];
}

interface SbomDocument {
    readonly bomFormat?:    string;
    readonly specVersion?:  string;
    readonly version?:      number;
    readonly serialNumber?: string;
    readonly metadata?: {
        readonly component?: SbomComponent;
    };
    readonly components?:   readonly SbomComponent[];
    readonly dependencies?: readonly { readonly ref?: string; readonly dependsOn?: readonly string[] }[];
}

describe('Desktop static security sink audit', () => {

    const sourceFiles = collectSourceFiles(srcRoot, [ '.ts', '.cjs' ]);

    const forbiddenSinks: ReadonlyArray<{ readonly name: string; readonly pattern: RegExp }> = [
        { name: 'innerHTML',                pattern: /\.innerHTML\b/ },
        { name: 'outerHTML',                pattern: /\.outerHTML\b/ },
        { name: 'insertAdjacentHTML',       pattern: /\.insertAdjacentHTML\s*\(/ },
        { name: 'setHTMLUnsafe',            pattern: /\.setHTMLUnsafe\s*\(/ },
        { name: 'createContextualFragment', pattern: /\.createContextualFragment\s*\(/ },
        { name: 'srcdoc',                   pattern: /\.srcdoc\b/ },
        { name: 'document.write/writeln',   pattern: /\bdocument\.write(?:ln)?\s*\(/ },
        { name: 'eval()',                   pattern: /\beval\s*\(/ },
        { name: 'new Function()',           pattern: /\bnew\s+Function\s*\(/ },
        { name: 'DOMParser HTML parsing',   pattern: /parseFromString\s*\([^)]*['"]text\/html['"]/i },
        { name: 'string setTimeout/Interval', pattern: /\bset(?:Timeout|Interval)\s*\(\s*['"`]/ }
    ];

    test('src/ts/**/*.ts and src/*.cjs contain zero forbidden HTML or code-execution sinks', () => {
        expect(sourceFiles.length).toBeGreaterThan(10);

        const violations: string[] = [];
        for (const filePath of sourceFiles) {
            const raw    = readFileSync(filePath, 'utf8');
            const code   = stripComments(raw);
            const rel    = relative(repoRoot, filePath).replace(/\\/g, '/');

            for (const sink of forbiddenSinks) {
                if (sink.pattern.test(code))
                    violations.push(`${rel}: forbidden sink "${sink.name}"`);
            }
        }

        expect(violations).toEqual([]);
    });

    test('src/index.html enforces strict CSP and contains no inline event handlers or javascript: URLs', () => {
        const html = readFileSync(join(srcRoot, 'index.html'), 'utf8');

        const cspMatch = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(html);
        expect(cspMatch).not.toBeNull();

        const csp = (cspMatch?.[1] ?? '').replace(/\s+/g, ' ');
        expect(csp).toContain("default-src 'self'");
        expect(csp).toContain("object-src 'none'");
        expect(csp).toContain("base-uri 'self'");
        expect(csp).toContain("form-action 'none'");
        expect(csp).toContain("script-src 'self'");
        expect(csp).not.toContain("'unsafe-eval'");
        expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/i);

        // No inline DOM event handlers (onclick=, onerror=, onload=, etc.).
        expect(html).not.toMatch(/\son[a-z]+\s*=/i);
        // No javascript: URLs anywhere in markup.
        expect(html).not.toMatch(/javascript:/i);
    });

    test('src/main.cjs enforces hardened Electron BrowserWindow security defaults and sender checks on all IPC handlers', () => {
        const mainSource = stripComments(readFileSync(join(srcRoot, 'main.cjs'), 'utf8'));

        expect(mainSource).toMatch(/nodeIntegration\s*:\s*false/);
        expect(mainSource).toMatch(/nodeIntegrationInWorker\s*:\s*false/);
        expect(mainSource).toMatch(/contextIsolation\s*:\s*true/);
        expect(mainSource).toMatch(/sandbox\s*:\s*true/);
        expect(mainSource).toMatch(/webSecurity\s*:\s*true/);
        expect(mainSource).toMatch(/allowRunningInsecureContent\s*:\s*false/);

        // Every ipcMain.on / ipcMain.handle registration must check isMainRendererSender(event).
        const ipcRegistrations = Array.from(mainSource.matchAll(/ipcMain\.(?:on|handle)\s*\(\s*['"]([^'"]+)['"]/g));
        expect(ipcRegistrations.length).toBeGreaterThanOrEqual(10);

        for (let i = 0; i < ipcRegistrations.length; i++) {
            const match    = ipcRegistrations[i];
            const channel  = match?.[1] ?? '';
            const start    = match?.index ?? 0;
            const end      = ipcRegistrations[i + 1]?.index ?? mainSource.length;
            const body     = mainSource.slice(start, end);

            expect(body, `IPC handler "${channel}" must validate isMainRendererSender(event)`).toContain('isMainRendererSender(event)');
        }
    });

});

describe('SBOM structural and supply-chain consistency audit', () => {

    test('generated SBOM is valid CycloneDX, matches package.json/package-lock.json, and has no local file links', () => {
        const packageJson = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')) as PackageJsonFile;
        const packageLock = JSON.parse(readFileSync(join(repoRoot, 'package-lock.json'), 'utf8')) as PackageLockFile;

        // sbom.json is a build/CI artifact (gitignored). Use an existing local
        // build artifact when present, or generate one into a temporary directory
        // so tests pass out of the box on a clean checkout.
        const localSbomPath = join(repoRoot, 'sbom.json');
        let sbomRaw: string;
        if (existsSync(localSbomPath)) {
            sbomRaw = readFileSync(localSbomPath, 'utf8');
        }
        else {
            const tempDir      = mkdtempSync(join(tmpdir(), 'chargy-sbom-audit-'));
            const tempSbomPath = join(tempDir, 'sbom.json');
            try {
                const cyclonedxCli = join(repoRoot, 'node_modules', '@cyclonedx', 'cyclonedx-npm', 'bin', 'cyclonedx-npm-cli.js');
                execFileSync(process.execPath, [
                    cyclonedxCli,
                    '--package-lock-only',
                    '--output-format', 'json',
                    '--output-file', tempSbomPath
                ], { cwd: repoRoot, stdio: 'pipe' });
                sbomRaw = readFileSync(tempSbomPath, 'utf8');
            }
            finally {
                rmSync(tempDir, { recursive: true, force: true });
            }
        }

        const sbom = JSON.parse(sbomRaw) as SbomDocument;

        expect(sbom.bomFormat).toBe('CycloneDX');
        expect(typeof sbom.specVersion).toBe('string');
        expect(sbom.specVersion).toMatch(/^1\.[5-9]$/);
        expect(sbom.version).toBeGreaterThanOrEqual(1);
        expect(sbom.serialNumber).toMatch(/^urn:uuid:[0-9a-f-]+$/i);

        expect(sbom.metadata?.component?.name).toBe(packageJson.name);
        expect(sbom.metadata?.component?.version).toBe(packageJson.version);

        const components = sbom.components ?? [];
        expect(components.length).toBeGreaterThan(20);
        expect((sbom.dependencies ?? []).length).toBeGreaterThan(20);

        const byFullName = new Map<string, SbomComponent>();
        for (const component of components) {
            const fullName = component.group !== undefined && component.group !== ''
                ? `${component.group}/${component.name ?? ''}`
                : (component.name ?? '');
            expect(fullName.length).toBeGreaterThan(0);
            expect(component.version, `component ${fullName} must declare version`).toBeTruthy();
            expect(component.purl, `component ${fullName} must declare purl`).toMatch(/^pkg:npm\//);

            for (const ref of component.externalReferences ?? []) {
                expect(ref.url ?? '', `component ${fullName} must not reference local file: paths`).not.toMatch(/^file:/i);
            }

            if (!byFullName.has(fullName))
                byFullName.set(fullName, component);
        }

        // Verify all direct production dependencies plus transitive chargy-core are present
        // and carry a valid registry distribution URL with SHA-512 hash.
        const requiredPackages = [
            ...Object.keys(packageJson.dependencies),
            '@open-charging-cloud/chargy-core'
        ];

        for (const pkgName of requiredPackages) {
            const component = byFullName.get(pkgName);
            expect(component, `SBOM must contain ${pkgName}`).toBeDefined();

            const distRef = (component?.externalReferences ?? []).find(ref => ref.type === 'distribution');
            expect(distRef?.url, `${pkgName} must have an https registry distribution URL`).toMatch(/^https:\/\/registry\.npmjs\.org\//);

            const hasSha512 = (distRef?.hashes ?? []).some(hash => hash.alg === 'SHA-512' && hash.content.length === 128);
            expect(hasSha512, `${pkgName} must carry a 128-hex-char SHA-512 distribution hash`).toBe(true);
        }

        // Verify package-lock.json contains no local symlinked packages.
        const lockPackages = packageLock.packages ?? {};
        for (const [ pkgPath, entry ] of Object.entries(lockPackages)) {
            if (pkgPath === '')
                continue;
            expect(entry.link, `package-lock.json must not contain linked local package "${pkgPath}"`).not.toBe(true);
            expect(entry.resolved ?? '', `package-lock.json entry "${pkgPath}" must not resolve to ../`).not.toMatch(/^\.\.\//);
        }
    });

});
