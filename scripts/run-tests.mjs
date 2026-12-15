#!/usr/bin/env node
/**
 * Runs every unit/security test file in its own `tsx` process.
 *
 * Each file sets up its own mocks (tests/security/test-env.ts) and may call
 * process.exit, so they must not share a process. No database or network is used.
 *
 * Usage:
 *   npm test                  # all files in tests/security
 *   npm test -- outreach      # only files whose name contains "outreach"
 *   TEST_CONCURRENCY=2 npm test
 */
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { cpus } from 'node:os';

const ROOT = process.cwd();
const DIRS = ['tests/security'];
const filter = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const verbose = process.argv.includes('--verbose');
const concurrency = Math.max(1, Number(process.env.TEST_CONCURRENCY) || Math.min(4, cpus().length));
const TIMEOUT_MS = Number(process.env.TEST_TIMEOUT_MS) || 180_000;

const files = DIRS.flatMap((dir) =>
  readdirSync(join(ROOT, dir))
    .filter((f) => f.endsWith('.test.ts'))
    .map((f) => join(dir, f))
)
  .filter((f) => filter.length === 0 || filter.some((term) => f.includes(term)))
  .sort();

if (files.length === 0) {
  console.error(`No test files matched ${JSON.stringify(filter)}.`);
  process.exit(1);
}

const tsxBin = join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');

function runFile(file) {
  return new Promise((resolve) => {
    const started = Date.now();
    let output = '';
    const child = spawn(process.execPath, [tsxBin, file], {
      cwd: ROOT,
      env: { ...process.env, NODE_ENV: 'test', FORCE_COLOR: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    const timer = setTimeout(() => {
      output += `\n[run-tests] Timed out after ${TIMEOUT_MS / 1000}s`;
      child.kill('SIGKILL');
    }, TIMEOUT_MS);
    child.on('close', (code) => {
      clearTimeout(timer);
      const results = output.match(/Results: (\d+) passed, (\d+) failed/);
      resolve({
        file,
        ok: code === 0,
        passed: results ? Number(results[1]) : null,
        failed: results ? Number(results[2]) : null,
        ms: Date.now() - started,
        output,
      });
    });
  });
}

const queue = [...files];
const results = [];
async function worker() {
  while (queue.length) {
    const file = queue.shift();
    const r = await runFile(file);
    results.push(r);
    const counts = r.passed === null ? '' : ` (${r.passed} passed${r.failed ? `, ${r.failed} failed` : ''})`;
    console.log(`${r.ok ? '✅' : '❌'} ${relative(ROOT, r.file)}${counts} ${(r.ms / 1000).toFixed(1)}s`);
    if (verbose || !r.ok) console.log(r.output.trim().split('\n').map((l) => `    ${l}`).join('\n'));
  }
}

const t0 = Date.now();
await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, worker));

const failedFiles = results.filter((r) => !r.ok);
const totalPassed = results.reduce((a, r) => a + (r.passed || 0), 0);
const totalFailed = results.reduce((a, r) => a + (r.failed || 0), 0);
console.log(
  `\n${failedFiles.length ? '❌' : '✅'} ${results.length - failedFiles.length}/${results.length} files passed · ` +
    `${totalPassed} tests passed${totalFailed ? `, ${totalFailed} failed` : ''} · ${((Date.now() - t0) / 1000).toFixed(1)}s`
);
process.exit(failedFiles.length ? 1 : 0);
