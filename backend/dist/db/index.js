"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.pool = void 0;
exports.initDatabase = initDatabase;
exports.query = query;
const pg_1 = require("pg");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const config_1 = require("../config");
exports.pool = new pg_1.Pool({
    connectionString: config_1.config.databaseUrl,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    max: 10
});
let isInitialized = false;
/**
 * Initializes database schema and seeds the sample test user from .env
 */
async function initDatabase() {
    if (isInitialized)
        return true;
    try {
        const client = await exports.pool.connect();
        try {
            console.log('[PostgreSQL] Connected to PostgreSQL at', config_1.config.databaseUrl.replace(/:[^:@]+@/, ':****@'));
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
            const testEmail = config_1.config.testUserEmail.toLowerCase().trim();
            const userCheck = await client.query('SELECT id, email FROM users WHERE LOWER(email) = $1', [testEmail]);
            if (userCheck.rows.length === 0) {
                const hashedPassword = await bcryptjs_1.default.hash(config_1.config.testUserPassword, 10);
                await client.query(`INSERT INTO users (name, email, password_hash, role)
           VALUES ($1, $2, $3, $4)`, ['Lead Operator', testEmail, hashedPassword, 'Range Administrator']);
                console.log(`[PostgreSQL] Seeded test user account: ${testEmail}`);
            }
            else {
                console.log(`[PostgreSQL] Test user account already present: ${testEmail}`);
            }
            isInitialized = true;
            return true;
        }
        finally {
            client.release();
        }
    }
    catch (error) {
        console.error('[PostgreSQL] Database initialization error:', error);
        return false;
    }
}
async function query(text, params) {
    return exports.pool.query(text, params);
}
