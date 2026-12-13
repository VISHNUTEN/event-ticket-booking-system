import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import {
  createPostgresTestPrismaClient,
  ensurePostgresTestDatabaseMigrated,
  getPostgresTestDatabaseUrl,
  resetPostgresDatabase
} from '../setup.postgres';

describe('PostgreSQL Test Database Safety Guards', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('accepts local PostgreSQL hosts (localhost, 127.0.0.1, ::1)', () => {
    const localUrls = [
      'postgresql://postgres:secret@localhost:5432/etbs_test',
      'postgres://postgres:secret@127.0.0.1:5433/etbs_test',
      'postgresql://postgres:secret@[::1]:5432/etbs_test'
    ];

    for (const url of localUrls) {
      expect(
        getPostgresTestDatabaseUrl({
          NODE_ENV: 'test',
          DATABASE_URL: 'file:./dev.db',
          TEST_DATABASE_URL: url
        })
      ).toBe(url);
    }
  });

  it('rejects remote PostgreSQL URLs by default without explicit opt-in', () => {
    const remoteUrl = 'postgresql://user:supersecret@db.example.neon.tech:5432/etbs_test';

    expect(() =>
      getPostgresTestDatabaseUrl({
        NODE_ENV: 'development',
        DATABASE_URL: 'file:./dev.db',
        TEST_DATABASE_URL: remoteUrl
      })
    ).toThrow(/Refusing remote TEST_DATABASE_URL/i);
  });

  it('accepts a remote PostgreSQL test URL with explicit opt-in and _test or _testing db name', () => {
    const remoteTestUrl =
      'postgresql://user:supersecret@ep-demo.us-east-2.aws.neon.tech:5432/event_booking_test?sslmode=require';
    const remoteTestingUrl =
      'postgresql://user:supersecret@db.supabase.co:5432/event_booking_testing?sslmode=require';

    expect(
      getPostgresTestDatabaseUrl({
        NODE_ENV: 'test',
        DATABASE_URL: 'file:./dev.db',
        TEST_DATABASE_URL: remoteTestUrl,
        ALLOW_REMOTE_TEST_DATABASE_URL: 'true'
      })
    ).toBe(remoteTestUrl);

    expect(
      getPostgresTestDatabaseUrl({
        NODE_ENV: 'test',
        DATABASE_URL: 'file:./dev.db',
        TEST_DATABASE_URL: remoteTestingUrl,
        ALLOW_REMOTE_TEST_DATABASE_URL: 'true'
      })
    ).toBe(remoteTestingUrl);
  });

  it('rejects remote URLs with opt-in when database name looks like production (does not end with _test or _testing)', () => {
    const prodLikeUrls = [
      'postgresql://user:supersecret@ep-demo.aws.neon.tech:5432/neondb?sslmode=require',
      'postgresql://user:supersecret@db.supabase.co:5432/postgres',
      'postgresql://user:supersecret@db.example.com:5432/event_booking_prod'
    ];

    for (const url of prodLikeUrls) {
      expect(() =>
        getPostgresTestDatabaseUrl({
          NODE_ENV: 'development',
          DATABASE_URL: 'file:./dev.db',
          TEST_DATABASE_URL: url,
          ALLOW_REMOTE_TEST_DATABASE_URL: 'true'
        })
      ).toThrow(/must end with "_test" or "_testing"/i);
    }
  });

  it('rejects TEST_DATABASE_URL matching production DATABASE_URL (exact or matching host+database)', () => {
    const prodUrl =
      'postgresql://prod_user:TopSecretPass99@ep-prod-pooler.aws.neon.tech:5432/app_test?sslmode=require';

    // Exact match
    expect(() =>
      getPostgresTestDatabaseUrl({
        NODE_ENV: 'development',
        DATABASE_URL: prodUrl,
        TEST_DATABASE_URL: prodUrl,
        ALLOW_REMOTE_TEST_DATABASE_URL: 'true'
      })
    ).toThrow(/must not match DATABASE_URL/i);

    // Different credentials/pooler suffix/query params pointing to same host + database
    expect(() =>
      getPostgresTestDatabaseUrl({
        NODE_ENV: 'development',
        DATABASE_URL: prodUrl,
        TEST_DATABASE_URL:
          'postgresql://other_user:OtherSecret@ep-prod.aws.neon.tech:5432/app_test',
        ALLOW_REMOTE_TEST_DATABASE_URL: 'true'
      })
    ).toThrow(/matches the host and database configured in DATABASE_URL/i);
  });

  it('blocks execution when NODE_ENV=production regardless of case or surrounding whitespace', () => {
    const productionVariants = ['production', 'PRODUCTION', '  Production  ', '\tproduction\n'];

    for (const envValue of productionVariants) {
      expect(() =>
        getPostgresTestDatabaseUrl({
          NODE_ENV: envValue,
          TEST_DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/etbs_test'
        })
      ).toThrow(/NODE_ENV=production/i);
    }
  });

  it('rejects missing, non-postgresql, and malformed URLs without leaking secrets or connection strings', () => {
    const secretToken = 'VerySecretPgPassword42';
    const invalidInputs: Array<Record<string, string | undefined>> = [
      { TEST_DATABASE_URL: undefined },
      { TEST_DATABASE_URL: '   ' },
      { TEST_DATABASE_URL: `not-a-valid-url-${secretToken}` },
      { TEST_DATABASE_URL: `mysql://user:${secretToken}@localhost:3306/etbs_test` },
      { TEST_DATABASE_URL: `file:./prisma/test.db` },
      { TEST_DATABASE_URL: `postgresql://user:${secretToken}@localhost:5432/` },
      { TEST_DATABASE_URL: `postgresql://user:${secretToken}@/etbs_test` }
    ];

    for (const env of invalidInputs) {
      let caughtError: Error | undefined;
      try {
        getPostgresTestDatabaseUrl({ NODE_ENV: 'test', ...env });
      } catch (error) {
        caughtError = error as Error;
      }

      expect(caughtError).toBeInstanceOf(Error);
      expect(caughtError?.message).not.toContain(secretToken);
      const trimmedUrl = env.TEST_DATABASE_URL?.trim();
      if (trimmedUrl) {
        expect(caughtError?.message).not.toContain(trimmedUrl);
      }
    }
  });

  it('never falls back to DATABASE_URL and validates before migrating, creating client, or resetting tables', async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://postgres:secret@localhost:5432/etbs_test';
    delete process.env.TEST_DATABASE_URL;

    const mockPrisma = {
      booking: { deleteMany: vi.fn() },
      event: { deleteMany: vi.fn() },
      user: { deleteMany: vi.fn() }
    } as unknown as PrismaClient;

    expect(() => ensurePostgresTestDatabaseMigrated()).toThrow(/Missing TEST_DATABASE_URL/i);
    expect(() => createPostgresTestPrismaClient()).toThrow(/Missing TEST_DATABASE_URL/i);
    await expect(resetPostgresDatabase(mockPrisma)).rejects.toThrow(/Missing TEST_DATABASE_URL/i);

    expect(mockPrisma.booking.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.event.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.user.deleteMany).not.toHaveBeenCalled();
  });
});
