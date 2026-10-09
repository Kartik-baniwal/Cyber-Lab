import { Pool } from 'pg';
import bcrypt from 'bcryptjs';
import { config } from '../config';

export const pool = new Pool({
  connectionString: config.databaseUrl,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  max: 10
});

let isInitialized = false;

/**
 * Initializes database schema and seeds the sample test user from .env
 */
export async function initDatabase(): Promise<boolean> {
  if (isInitialized) return true;

  try {
    const client = await pool.connect();
    try {
      console.log('[PostgreSQL] Connected to PostgreSQL at', config.databaseUrl.replace(/:[^:@]+@/, ':****@'));

      // Create users table if not exists
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          name VARCHAR(255) DEFAULT 'Operator',
          email VARCHAR(255) UNIQUE NOT NULL,
          password_hash VARCHAR(255) NOT NULL,
          role VARCHAR(100) DEFAULT 'Security Analyst',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        );
      `);
      console.log('[PostgreSQL] Users table verified/created.');

      // Check and seed sample test user from .env
      const testEmail = config.testUserEmail.toLowerCase().trim();
      const userCheck = await client.query('SELECT id, email FROM users WHERE LOWER(email) = $1', [testEmail]);

      if (userCheck.rows.length === 0) {
        const hashedPassword = await bcrypt.hash(config.testUserPassword, 10);
        await client.query(
          `INSERT INTO users (name, email, password_hash, role)
           VALUES ($1, $2, $3, $4)`,
          ['Lead Operator', testEmail, hashedPassword, 'Range Administrator']
        );
        console.log(`[PostgreSQL] Seeded test user account: ${testEmail}`);
      } else {
        console.log(`[PostgreSQL] Test user account already present: ${testEmail}`);
      }

      isInitialized = true;
      return true;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('[PostgreSQL] Database initialization error:', error);
    return false;
  }
}

export async function query(text: string, params?: any[]) {
  return pool.query(text, params);
}
