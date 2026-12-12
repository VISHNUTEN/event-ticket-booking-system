import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { createTestPrismaClient, resetDatabase } from '../setup';
import { seedDatabase } from '../../prisma/seed';

describe('Phase 2: Database Schema, Constraints & Idempotent Seed', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrismaClient();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('Unique Constraints', () => {
    it('enforces unique email on users', async () => {
      await prisma.user.create({
        data: {
          name: 'User One',
          email: 'unique@example.com',
          passwordHash: 'hashed-value'
        }
      });

      await expect(
        prisma.user.create({
          data: {
            name: 'User Two',
            email: 'unique@example.com',
            passwordHash: 'hashed-value'
          }
        })
      ).rejects.toThrow();
    });

    it('enforces unique event_code on events', async () => {
      const futureDate = new Date(Date.now() + 86_400_000);

      await prisma.event.create({
        data: {
          eventCode: 'EVT-001',
          name: 'First Event',
          venue: 'Main Hall',
          category: 'conference',
          dateTime: futureDate,
          ticketPrice: 500,
          seatsAvailable: 100
        }
      });

      await expect(
        prisma.event.create({
          data: {
            eventCode: 'EVT-001',
            name: 'Duplicate Code Event',
            venue: 'Side Hall',
            category: 'concert',
            dateTime: futureDate,
            ticketPrice: 700,
            seatsAvailable: 50
          }
        })
      ).rejects.toThrow();
    });
  });

  describe('Foreign Keys & Delete Restrictions', () => {
    it('rejects bookings referencing a non-existent user or event', async () => {
      await expect(
        prisma.booking.create({
          data: {
            userId: 99999,
            eventId: 99999,
            tickets: 2,
            totalPrice: 1000
          }
        })
      ).rejects.toThrow();
    });

    it('prevents deleting an event that has existing bookings (ON DELETE RESTRICT)', async () => {
      const user = await prisma.user.create({
        data: {
          name: 'Booker',
          email: 'booker@example.com',
          passwordHash: 'hashed-value'
        }
      });

      const event = await prisma.event.create({
        data: {
          eventCode: 'EVT-RESTRICT',
          name: 'Protected Event',
          venue: 'Arena',
          category: 'sports',
          dateTime: new Date(Date.now() + 86_400_000),
          ticketPrice: 300,
          seatsAvailable: 40
        }
      });

      await prisma.booking.create({
        data: {
          userId: user.id,
          eventId: event.id,
          tickets: 2,
          totalPrice: 600
        }
      });

      await expect(
        prisma.event.delete({ where: { id: event.id } })
      ).rejects.toThrow();
    });
  });

  describe('SQL CHECK Constraints', () => {
    it('rejects negative ticket_price and negative seats_available', async () => {
      const futureIso = new Date(Date.now() + 86_400_000).toISOString();

      await expect(
        prisma.$executeRawUnsafe(
          `INSERT INTO "events" ("event_code", "name", "venue", "category", "date_time", "ticket_price", "seats_available", "updated_at")
           VALUES ('NEG-PRICE', 'Bad Price', 'Hall', 'concert', ?, -10, 10, ?)`,
          futureIso,
          futureIso
        )
      ).rejects.toThrow();

      await expect(
        prisma.$executeRawUnsafe(
          `INSERT INTO "events" ("event_code", "name", "venue", "category", "date_time", "ticket_price", "seats_available", "updated_at")
           VALUES ('NEG-SEATS', 'Bad Seats', 'Hall', 'concert', ?, 10, -1, ?)`,
          futureIso,
          futureIso
        )
      ).rejects.toThrow();
    });

    it('rejects booking tickets < 1 and negative total_price', async () => {
      const user = await prisma.user.create({
        data: {
          name: 'Checker',
          email: 'checker@example.com',
          passwordHash: 'hashed-value'
        }
      });

      const event = await prisma.event.create({
        data: {
          eventCode: 'EVT-CHECK',
          name: 'Check Event',
          venue: 'Theatre',
          category: 'theatre',
          dateTime: new Date(Date.now() + 86_400_000),
          ticketPrice: 250,
          seatsAvailable: 20
        }
      });

      await expect(
        prisma.booking.create({
          data: {
            userId: user.id,
            eventId: event.id,
            tickets: 0,
            totalPrice: 0
          }
        })
      ).rejects.toThrow();

      await expect(
        prisma.booking.create({
          data: {
            userId: user.id,
            eventId: event.id,
            tickets: 1,
            totalPrice: -50
          }
        })
      ).rejects.toThrow();
    });
  });

  describe('Idempotent & Secure Database Seeding', () => {
    it('requires non-empty passwords instead of falling back to hardcoded secrets', async () => {
      await expect(
        seedDatabase(prisma, {
          adminEmail: 'admin@test.local',
          adminPassword: '',
          customerEmail: 'customer@test.local',
          customerPassword: 'test-only-customer-input'
        })
      ).rejects.toThrow(/SEED_ADMIN_PASSWORD/i);
    });

    it('seeds admin, customer, and upcoming events idempotently with hashed passwords', async () => {
      const testSeedConfig = {
        adminEmail: 'ADMIN@Test.Local',
        adminPassword: 'temp-test-admin-input',
        customerEmail: 'Customer@Test.Local',
        customerPassword: 'temp-test-customer-input'
      };

      await seedDatabase(prisma, testSeedConfig);
      await seedDatabase(prisma, testSeedConfig);

      const users = await prisma.user.findMany({ orderBy: { email: 'asc' } });
      const events = await prisma.event.findMany();

      expect(users).toHaveLength(2);
      const admin = users.find((u) => u.role === 'ADMIN');
      const customer = users.find((u) => u.role === 'CUSTOMER');

      expect(admin?.email).toBe('admin@test.local');
      expect(customer?.email).toBe('customer@test.local');
      expect(admin?.passwordHash).not.toBe(testSeedConfig.adminPassword);
      expect(await bcrypt.compare(testSeedConfig.adminPassword, admin!.passwordHash)).toBe(true);
      expect(await bcrypt.compare(testSeedConfig.customerPassword, customer!.passwordHash)).toBe(true);

      expect(events.length).toBeGreaterThanOrEqual(4);
      for (const evt of events) {
        expect(evt.dateTime.getTime()).toBeGreaterThan(Date.now());
      }
    });
  });
});
