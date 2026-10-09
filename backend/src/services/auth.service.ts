import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../db';
import { config } from '../config';

export interface UserPayload {
  id: number;
  email: string;
  name: string;
  role: string;
}

export class AuthService {
  private static instance: AuthService;

  private constructor() {}

  public static getInstance(): AuthService {
    if (!AuthService.instance) {
      AuthService.instance = new AuthService();
    }
    return AuthService.instance;
  }

  public async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, 10);
  }

  public async comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  public generateToken(user: UserPayload): string {
    const payload = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role
    };
    return jwt.sign(payload, config.jwtSecret, {
      expiresIn: config.jwtExpiresIn as any
    });
  }

  public verifyToken(token: string): UserPayload | null {
    try {
      return jwt.verify(token, config.jwtSecret) as UserPayload;
    } catch {
      return null;
    }
  }

  public async registerUser(name: string, email: string, password: string, role: string = 'Security Analyst') {
    const normalizedEmail = email.toLowerCase().trim();

    // Check if user already exists
    const existing = await query('SELECT id FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
    if (existing.rows.length > 0) {
      throw new Error('An account with this email already exists.');
    }

    const passwordHash = await this.hashPassword(password);
    const result = await query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, created_at`,
      [name.trim() || 'Operator', normalizedEmail, passwordHash, role]
    );

    const user = result.rows[0];
    const token = this.generateToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role
    });

    return { token, user };
  }

  public async loginUser(email: string, password: string) {
    const normalizedEmail = email.toLowerCase().trim();

    const result = await query(
      'SELECT id, name, email, password_hash, role, created_at FROM users WHERE LOWER(email) = $1',
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      throw new Error('Invalid email or password.');
    }

    const userRecord = result.rows[0];
    const isMatch = await this.comparePassword(password, userRecord.password_hash);
    if (!isMatch) {
      throw new Error('Invalid email or password.');
    }

    const user = {
      id: userRecord.id,
      name: userRecord.name,
      email: userRecord.email,
      role: userRecord.role,
      created_at: userRecord.created_at
    };

    const token = this.generateToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role
    });

    return { token, user };
  }

  public async getUserById(id: number) {
    const result = await query('SELECT id, name, email, role, created_at FROM users WHERE id = $1', [id]);
    if (result.rows.length === 0) return null;
    return result.rows[0];
  }
}
