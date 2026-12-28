// Full-stack test: throwaway PostgreSQL -> real Go backend -> Vite -> real browser.
// Usage: npm run test:e2e   (needs Go and PostgreSQL binaries; no Docker, no running server)
// `npm run local` starts the same stack and keeps it open for manual checking (Ctrl+C stops it).
// `npm run demo` does that with made-up shop data already in it, for presentations.
// Env: PG_BIN = folder with initdb/pg_ctl. E2E_DB_URL = use an EMPTY throwaway database instead.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.resolve(frontend, '..', 'backend');
const work = mkdtempSync(path.join(tmpdir(), 'zarsanj-e2e-'));
const exe = process.platform === 'win32' ? '.exe' : '';
const PG_PORT = process.env.E2E_PG_PORT || '5440';

const pgBin =
  process.env.PG_BIN ||
  (process.platform === 'win32' ? 'C:\\Program Files\\PostgreSQL\\17\\bin' : '');
const pg = (name) => (pgBin ? path.join(pgBin, name + exe) : name);
const data = path.join(work, 'pgdata');

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (res.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${res.status ?? res.error})`);
}

let startedPg = false;
let status = 1;
try {
  let dbUrl = process.env.E2E_DB_URL;
  if (!dbUrl) {
    run(pg('initdb'), ['-D', data, '-U', 'e2e', '--auth=trust', '-E', 'UTF8', '--no-locale'], { stdio: 'ignore' });
    // UTC like the postgres docker image, so timezone bugs show up here too.
    run(pg('pg_ctl'), ['start', '-w', '-D', data, '-l', path.join(work, 'pg.log'),
      '-o', `-p ${PG_PORT} -c listen_addresses=localhost -c timezone=UTC`], { stdio: 'ignore' });
    startedPg = true;
    dbUrl = `postgres://e2e@localhost:${PG_PORT}/postgres?sslmode=disable`;
  }

  const env = {
    ...process.env,
    DB_URL: dbUrl,
    JWT_SECRET: 'e2e-only-secret-0123456789',
    PORT: process.env.E2E_API_PORT || '8090',
    VAT_BPS: '1000',
    ADMIN_USERNAME: 'admin',
    ADMIN_PASSWORD: 'e2e-owner-pass',
    CASHIER_PASSWORD: 'e2e-cashier-pass',
  };
  const bin = (name) => path.join(work, name + exe);
  const demo = process.argv.includes('--demo');
  for (const name of ['migrate', 'seed-admin', 'server', ...(demo ? ['seed-demo'] : [])]) {
    run('go', ['build', '-o', bin(name), `./cmd/${name}`], { cwd: backend });
  }
  run(bin('migrate'), ['up'], { env });
  run(bin('seed-admin'), [], { env });
  if (demo) run(bin('seed-demo'), [], { env });

  if (process.argv[2] === '--serve') {
    const webPort = process.env.E2E_WEB_PORT || '5190';
    const children = [
      spawn(bin('server'), [], { env, stdio: 'inherit' }),
      spawn(process.execPath, [path.join(frontend, 'node_modules/vite/bin/vite.js'), '--port', webPort, '--strictPort'], {
        cwd: frontend,
        stdio: 'inherit',
        env: { ...env, API_PROXY_TARGET: `http://localhost:${env.PORT}` },
      }),
    ];
    console.log(`\nOpen http://localhost:${webPort}  user: ${env.ADMIN_USERNAME}  password: ${env.ADMIN_PASSWORD}${demo ? `\nCashier: cashier  password: ${env.CASHIER_PASSWORD}` : ''}\nThe data is temporary. Press Ctrl+C to stop.\n`);
    await new Promise((resolve) => {
      for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, resolve);
      for (const child of children) child.on('exit', resolve).on('error', resolve);
    });
    for (const child of children) child.kill();
    status = 0;
  } else {
    const cli = path.join(frontend, 'node_modules', '@playwright', 'test', 'cli.js');
    status = spawnSync(process.execPath, [cli, 'test', ...process.argv.slice(2)], {
      cwd: frontend,
      stdio: 'inherit',
      env: { ...env, E2E_SERVER_BIN: bin('server') },
    }).status ?? 1;
  }
} finally {
  if (startedPg && existsSync(data)) {
    try {
      execFileSync(pg('pg_ctl'), ['stop', '-D', data, '-m', 'immediate'], { stdio: 'ignore' });
    } catch {
      // already stopped
    }
  }
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
process.exit(status);
