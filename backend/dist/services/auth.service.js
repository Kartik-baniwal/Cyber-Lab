"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const db_1 = require("../db");
const config_1 = require("../config");
class AuthService {
    static instance;
    constructor() { }
    static getInstance() {
        if (!AuthService.instance) {
            AuthService.instance = new AuthService();
        }
        return AuthService.instance;
    }
    async hashPassword(password) {
        return bcryptjs_1.default.hash(password, 10);
    }
    async comparePassword(password, hash) {
        return bcryptjs_1.default.compare(password, hash);
    }
    generateToken(user) {
        const payload = {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role
        };
        return jsonwebtoken_1.default.sign(payload, config_1.config.jwtSecret, {
            expiresIn: config_1.config.jwtExpiresIn
        });
    }
    verifyToken(token) {
        try {
            return jsonwebtoken_1.default.verify(token, config_1.config.jwtSecret);
        }
        catch {
            return null;
        }
    }
    async registerUser(name, email, password, role = 'Security Analyst') {
        const normalizedEmail = email.toLowerCase().trim();
        // Check if user already exists
        const existing = await (0, db_1.query)('SELECT id FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
        if (existing.rows.length > 0) {
            throw new Error('An account with this email already exists.');
        }
        const passwordHash = await this.hashPassword(password);
        const result = await (0, db_1.query)(`INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, created_at`, [name.trim() || 'Operator', normalizedEmail, passwordHash, role]);
        const user = result.rows[0];
        const token = this.generateToken({
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role
        });
        return { token, user };
    }
    async loginUser(email, password) {
        const normalizedEmail = email.toLowerCase().trim();
        const result = await (0, db_1.query)('SELECT id, name, email, password_hash, role, created_at FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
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
    async getUserById(id) {
        const result = await (0, db_1.query)('SELECT id, name, email, role, created_at FROM users WHERE id = $1', [id]);
        if (result.rows.length === 0)
            return null;
        return result.rows[0];
    }
}
exports.AuthService = AuthService;
