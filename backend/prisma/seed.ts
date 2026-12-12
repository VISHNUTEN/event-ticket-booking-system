import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';

export interface SeedConfig {
  adminEmail: string;
  adminPassword: string;
  customerEmail: string;
  customerPassword: string;
}

interface SampleEventSeed {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  daysFromNow: number;
  ticketPrice: number;
  seatsAvailable: number;
}

const SAMPLE_EVENTS: SampleEventSeed[] = [
  {
    eventCode: 'CONC-2026-01',
    name: 'Indie Acoustic Night',
    venue: 'Bengaluru Palace Grounds',
    category: 'concert',
    daysFromNow: 14,
    ticketPrice: 1200,
    seatsAvailable: 150
  },
  {
    eventCode: 'CONF-2026-02',
    name: 'Full-Stack Craftsmanship Summit',
    venue: 'Hyderabad Convention Centre',
    category: 'conference',
    daysFromNow: 21,
    ticketPrice: 2500,
    seatsAvailable: 200
  },
  {
    eventCode: 'SPRT-2026-03',
    name: 'City Premier Football Derby',
    venue: 'Kanteerava Stadium',
    category: 'sports',
    daysFromNow: 28,
    ticketPrice: 800,
    seatsAvailable: 300
  },
  {
    eventCode: 'THTR-2026-04',
    name: 'The Midnight Stage Play',
    venue: 'Ranga Shankara Theatre',
    category: 'theatre',
    daysFromNow: 35,
    ticketPrice: 600,
    seatsAvailable: 90
  }
];

function requireNonEmptyEnv(value: string | undefined, name: string): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new Error(
      `Missing required seed configuration: ${name}. Set it in your local backend/.env before seeding.`
    );
  }
  return trimmed;
}

/**
 * Seeds an Admin user, a Customer user, and sample upcoming events idempotently.
 */
export async function seedDatabase(prisma: PrismaClient, config: SeedConfig): Promise<void> {
  const adminEmail = requireNonEmptyEnv(config.adminEmail, 'SEED_ADMIN_EMAIL').toLowerCase();
  const adminPassword = requireNonEmptyEnv(config.adminPassword, 'SEED_ADMIN_PASSWORD');
  const customerEmail = requireNonEmptyEnv(config.customerEmail, 'SEED_CUSTOMER_EMAIL').toLowerCase();
  const customerPassword = requireNonEmptyEnv(config.customerPassword, 'SEED_CUSTOMER_PASSWORD');

  const [adminPasswordHash, customerPasswordHash] = await Promise.all([
    bcrypt.hash(adminPassword, 10),
    bcrypt.hash(customerPassword, 10)
  ]);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: 'System Admin',
      role: Role.ADMIN
    },
    create: {
      name: 'System Admin',
      email: adminEmail,
      passwordHash: adminPasswordHash,
      role: Role.ADMIN
    }
  });

  await prisma.user.upsert({
    where: { email: customerEmail },
    update: {
      name: 'Sample Customer',
      role: Role.CUSTOMER
    },
    create: {
      name: 'Sample Customer',
      email: customerEmail,
      passwordHash: customerPasswordHash,
      role: Role.CUSTOMER
    }
  });

  const now = Date.now();
  for (const sample of SAMPLE_EVENTS) {
    const eventDate = new Date(now + sample.daysFromNow * 24 * 60 * 60 * 1000);
    await prisma.event.upsert({
      where: { eventCode: sample.eventCode },
      update: {},
      create: {
        eventCode: sample.eventCode,
        name: sample.name,
        venue: sample.venue,
        category: sample.category,
        dateTime: eventDate,
        ticketPrice: sample.ticketPrice,
        seatsAvailable: sample.seatsAvailable
      }
    });
  }
}

async function runCliSeed(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    await seedDatabase(prisma, {
      adminEmail: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com',
      adminPassword: process.env.SEED_ADMIN_PASSWORD ?? '',
      customerEmail: process.env.SEED_CUSTOMER_EMAIL ?? 'customer@example.com',
      customerPassword: process.env.SEED_CUSTOMER_PASSWORD ?? ''
    });
    console.log('Database seeded successfully.');
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  runCliSeed().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
