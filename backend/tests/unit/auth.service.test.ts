import { describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import { Role, type PrismaClient } from '@prisma/client';
import { AuthService } from '../../src/modules/auth/auth.service';
import { AppError } from '../../src/utils/appError';

describe('AuthService (Unit)', () => {
  const jwtSecret = 'service-unit-test-signing-key';

  function createMockPrisma() {
    return {
      user: {
        findUnique: vi.fn(),
        create: vi.fn()
      }
    } as unknown as PrismaClient;
  }

  it('hashes password, forces CUSTOMER role, and omits passwordHash on register', async () => {
    const mockPrisma = createMockPrisma();
    (mockPrisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    (mockPrisma.user.create as ReturnType<typeof vi.fn>).mockImplementation(async ({ data }) => ({
      id: 1,
      name: data.name,
      email: data.email,
      passwordHash: data.passwordHash,
      role: data.role,
      createdAt: new Date('2026-12-12T09:00:00.000Z'),
      updatedAt: new Date('2026-12-12T09:00:00.000Z')
    }));

    const service = new AuthService(mockPrisma, () => jwtSecret, '24h');
    const result = await service.register({
      name: 'Aarav Sharma',
      email: 'Aarav@Example.com',
      password: 'test-password-input'
    });

    expect(result.user).toEqual({
      id: 1,
      name: 'Aarav Sharma',
      email: 'aarav@example.com',
      role: Role.CUSTOMER,
      createdAt: new Date('2026-12-12T09:00:00.000Z')
    });
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(typeof result.token).toBe('string');

    const createArgs = (mockPrisma.user.create as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(createArgs.data.role).toBe(Role.CUSTOMER);
    expect(createArgs.data.passwordHash).not.toBe('test-password-input');
    expect(await bcrypt.compare('test-password-input', createArgs.data.passwordHash)).toBe(true);
  });

  it('throws 409 CONFLICT when registering an already-existing email', async () => {
    const mockPrisma = createMockPrisma();
    (mockPrisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 1,
      email: 'existing@example.com'
    });

    const service = new AuthService(mockPrisma, () => jwtSecret, '24h');
    await expect(
      service.register({
        name: 'Dup User',
        email: 'existing@example.com',
        password: 'test-password-input'
      })
    ).rejects.toMatchObject<Partial<AppError>>({
      statusCode: 409,
      code: 'CONFLICT'
    });
  });

  it('throws 401 UNAUTHORIZED when login email does not exist or password mismatches', async () => {
    const mockPrisma = createMockPrisma();
    const service = new AuthService(mockPrisma, () => jwtSecret, '24h');

    (mockPrisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    await expect(
      service.login({ email: 'missing@example.com', password: 'test-password-input' })
    ).rejects.toMatchObject<Partial<AppError>>({ statusCode: 401 });

    const passwordHash = await bcrypt.hash('correct-input', 10);
    (mockPrisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 2,
      name: 'Customer',
      email: 'customer@example.com',
      passwordHash,
      role: Role.CUSTOMER
    });

    await expect(
      service.login({ email: 'customer@example.com', password: 'wrong-input' })
    ).rejects.toMatchObject<Partial<AppError>>({ statusCode: 401 });
  });

  describe('Phase 7 Edge-Case Audit', () => {
    it('maps Prisma P2002 unique constraint race during register to 409 CONFLICT', async () => {
      const mockPrisma = createMockPrisma();
      (mockPrisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      (mockPrisma.user.create as ReturnType<typeof vi.fn>).mockRejectedValue(
        new (await import('@prisma/client')).Prisma.PrismaClientKnownRequestError(
          'Unique constraint failed',
          { code: 'P2002', clientVersion: '6.19.3' }
        )
      );

      const service = new AuthService(mockPrisma, () => jwtSecret, '24h');
      await expect(
        service.register({
          name: 'Race User',
          email: 'race@example.com',
          password: 'test-password-input'
        })
      ).rejects.toMatchObject<Partial<AppError>>({ statusCode: 409, code: 'CONFLICT' });
    });
  });
});
