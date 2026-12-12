import bcrypt from 'bcryptjs';
import { Prisma, Role, type PrismaClient } from '@prisma/client';
import { AppError } from '../../utils/appError';
import { signAccessToken } from '../../utils/jwt';
import type { LoginInput, RegisterInput } from './auth.schema';

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  createdAt?: Date;
}

export interface AuthResponse {
  user: PublicUser;
  token: string;
}

const SALT_ROUNDS = 10;

export class AuthService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly jwtSecretProvider: () => string,
    private readonly jwtExpiresIn = '24h'
  ) {}

  async register(input: RegisterInput): Promise<AuthResponse> {
    const email = input.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true }
    });
    if (existingUser) {
      throw AppError.conflict('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

    try {
      const user = await this.prisma.user.create({
        data: {
          name: input.name.trim(),
          email,
          passwordHash,
          role: Role.CUSTOMER
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true
        }
      });

      const publicUser = this.toPublicUser(user, true);
      const token = this.issueToken(publicUser);
      return { user: publicUser, token };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw AppError.conflict('Email is already registered');
      }
      throw error;
    }
  }

  async login(input: LoginInput): Promise<AuthResponse> {
    const email = input.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        passwordHash: true
      }
    });

    if (!user) {
      throw AppError.unauthorized('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw AppError.unauthorized('Invalid email or password');
    }

    const publicUser = this.toPublicUser(user, false);
    const token = this.issueToken(publicUser);
    return { user: publicUser, token };
  }

  private toPublicUser(
    user: { id: number; name: string; email: string; role: Role; createdAt?: Date },
    includeCreatedAt: boolean
  ): PublicUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      ...(includeCreatedAt && user.createdAt ? { createdAt: user.createdAt } : {})
    };
  }

  private issueToken(user: Pick<PublicUser, 'id' | 'email' | 'role'>): string {
    return signAccessToken(
      {
        userId: user.id,
        email: user.email,
        role: user.role
      },
      this.jwtSecretProvider(),
      this.jwtExpiresIn
    );
  }
}
