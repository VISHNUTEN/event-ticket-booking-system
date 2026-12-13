import { execSync } from 'node:child_process';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const backendRoot = path.resolve(__dirname, '..');
const LOCAL_POSTGRES_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

let migrated = false;

function tryParseUrl(rawUrl: string): URL | null {
  try {
    return new URL(rawUrl);
  } catch {
    return null;
  }
}

function extractDatabaseName(pathname: string): string {
  const trimmed = pathname.replace(/^\/+/, '').replace(/\/+$/, '');
  if (!trimmed || trimmed.includes('/')) {
    return '';
  }
  try {
    return decodeURIComponent(trimmed).trim();
  } catch {
    return '';
  }
}

function normalizePostgresHost(hostname: string): string {
  const normalized = hostname.trim().toLowerCase().replace('-pooler.', '.');
  if (LOCAL_POSTGRES_HOSTS.has(normalized)) {
    return 'localhost';
  }
  return normalized;
}

export function getPostgresTestDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env.NODE_ENV?.trim().toLowerCase() === 'production') {
    throw new Error('Refusing to run PostgreSQL integration tests while NODE_ENV=production');
  }

  const rawTestUrl = env.TEST_DATABASE_URL?.trim();
  if (!rawTestUrl) {
    throw new Error(
      'Missing TEST_DATABASE_URL environment variable for PostgreSQL integration tests.'
    );
  }

  const parsedTestUrl = tryParseUrl(rawTestUrl);
  if (!parsedTestUrl) {
    throw new Error(
      'Malformed TEST_DATABASE_URL: expected a valid PostgreSQL connection URL.'
    );
  }

  if (parsedTestUrl.protocol !== 'postgresql:' && parsedTestUrl.protocol !== 'postgres:') {
    throw new Error(
      'TEST_DATABASE_URL must be a PostgreSQL connection string (postgresql:// or postgres://).'
    );
  }

  const testHostname = parsedTestUrl.hostname.trim().toLowerCase();
  const testDbName = extractDatabaseName(parsedTestUrl.pathname);
  if (!testHostname || !testDbName) {
    throw new Error(
      'Malformed TEST_DATABASE_URL: connection URL must include a valid host and database name.'
    );
  }

  const isLocalHost = LOCAL_POSTGRES_HOSTS.has(testHostname);
  if (!isLocalHost) {
    const remoteAllowed = env.ALLOW_REMOTE_TEST_DATABASE_URL?.trim().toLowerCase() === 'true';
    if (!remoteAllowed) {
      throw new Error(
        'Refusing remote TEST_DATABASE_URL host by default. Use a local host (localhost, 127.0.0.1, ::1) or set ALLOW_REMOTE_TEST_DATABASE_URL=true with a *_test or *_testing database.'
      );
    }

    const lowerDbName = testDbName.toLowerCase();
    if (!lowerDbName.endsWith('_test') && !lowerDbName.endsWith('_testing')) {
      throw new Error(
        'Remote TEST_DATABASE_URL database name must end with "_test" or "_testing".'
      );
    }
  }

  const rawPrimaryUrl = env.DATABASE_URL?.trim();
  if (rawPrimaryUrl) {
    if (rawPrimaryUrl === rawTestUrl) {
      throw new Error(
        'Refusing to run integration tests: TEST_DATABASE_URL must not match DATABASE_URL.'
      );
    }

    const parsedPrimary = tryParseUrl(rawPrimaryUrl);
    if (
      parsedPrimary &&
      (parsedPrimary.protocol === 'postgresql:' || parsedPrimary.protocol === 'postgres:')
    ) {
      const primaryHost = normalizePostgresHost(parsedPrimary.hostname);
      const normalizedTestHost = normalizePostgresHost(testHostname);
      const primaryDbName = extractDatabaseName(parsedPrimary.pathname).toLowerCase();

      if (
        primaryHost &&
        primaryDbName &&
        primaryHost === normalizedTestHost &&
        primaryDbName === testDbName.toLowerCase()
      ) {
        throw new Error(
          'Refusing to run integration tests: TEST_DATABASE_URL matches the host and database configured in DATABASE_URL.'
        );
      }
    }
  }

  return rawTestUrl;
}

export function ensurePostgresTestDatabaseMigrated(): void {
  const testUrl = getPostgresTestDatabaseUrl();
  if (migrated) return;

  execSync('npx prisma migrate deploy --schema=prisma/postgresql/schema.prisma', {
    cwd: backendRoot,
    env: {
      ...process.env,
      DATABASE_URL: testUrl
    },
    stdio: 'pipe'
  });

  migrated = true;
}

export function createPostgresTestPrismaClient(): PrismaClient {
  const testUrl = getPostgresTestDatabaseUrl();
  ensurePostgresTestDatabaseMigrated();

  return new PrismaClient({
    datasources: {
      db: {
        url: testUrl
      }
    }
  });
}

export async function resetPostgresDatabase(prisma: PrismaClient): Promise<void> {
  getPostgresTestDatabaseUrl();
  await prisma.booking.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();
}
