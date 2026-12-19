import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function loadEnvLocalSafely(envPath) {
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const normalized = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const eqIdx = normalized.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = normalized.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    if (process.env[key] !== undefined && process.env[key] !== '') continue;

    let val = normalized.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      const quote = val[0];
      val = val.slice(1, -1);
      if (quote === '"') {
        val = val.replace(/\\n/g, '\n').replace(/\\"/g, '"');
      }
    } else {
      const hashIdx = val.indexOf(' #');
      if (hashIdx >= 0) {
        val = val.slice(0, hashIdx).trim();
      }
    }

    process.env[key] = val;
  }
}

function parseCliArgs(argv) {
  let live = false;
  let requireLive = false;
  let maxLiveCases = 3;
  let json = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--live') {
      live = true;
    } else if (arg === '--require-live') {
      live = true;
      requireLive = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg.startsWith('--cases=')) {
      const parsed = Number.parseInt(arg.slice('--cases='.length), 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        maxLiveCases = parsed;
      }
    } else if (arg === '--cases' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        maxLiveCases = parsed;
      }
      i += 1;
    }
  }

  return { live, requireLive, maxLiveCases, json };
}

async function main() {
  loadEnvLocalSafely(path.join(rootDir, '.env.local'));
  const cliOptions = parseCliArgs(process.argv.slice(2));

  const vite = await createServer({
    root: rootDir,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src'),
      },
    },
    server: {
      middlewareMode: true,
    },
  });

  let exitCode = 0;
  try {
    const runnerModule = await vite.ssrLoadModule('/src/server/ai/eval-runner.ts');
    const report = await runnerModule.runAuthoringEvalSuite(cliOptions);

    if (cliOptions.json) {
      const { markdownReport: _omitted, ...jsonSummary } = report;
      process.stdout.write(`${JSON.stringify(jsonSummary, null, 2)}\n`);
    } else {
      process.stdout.write(`${report.markdownReport}\n`);
    }

    if (!report.overallPassed) {
      exitCode = 1;
    }
  } finally {
    await vite.close();
  }

  process.exit(exitCode);
}

main().catch((error) => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  process.stderr.write(`[eval-ai-authoring] Fatal error: ${message}\n`);
  process.exit(1);
});
