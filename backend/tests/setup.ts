import { execSync } from 'node:child_process';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const backendRoot = path.resolve(__dirname, '..');
export const TEST_DATABASE_URL = `file:${path.join(backendRoot, 'prisma', 'test.db')}`;

let migrated = false;

export function ensureTestDatabaseMigrated(): void {
  if (migrated) return;

  execSync('npx prisma migrate deploy --schema=prisma/schema.prisma', {
    cwd: backendRoot,
    env: {
      ...process.env,
      DATABASE_URL: TEST_DATABASE_URL
    },
    stdio: 'pipe'
  });

  migrated = true;
}

export function createTestPrismaClient(): PrismaClient {
  ensureTestDatabaseMigrated();
  return new PrismaClient({
    datasources: {
      db: {
        url: TEST_DATABASE_URL
      }
    }
  });
}

export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.booking.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();
}
