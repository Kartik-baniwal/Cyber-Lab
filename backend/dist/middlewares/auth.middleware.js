"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireBearerToken = requireBearerToken;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const config_1 = require("../config");
/**
 * Middleware to enforce Bearer Token authentication.
 * Accepts:
 * 1. Valid JWT token signed with JWT_SECRET (Bearer <jwt> or ?token=<jwt>)
 * 2. Static API_BEARER_TOKEN (Bearer <token> or ?token=<token>)
 */
function requireBearerToken(req, res, next) {
    const authHeader = req.headers.authorization;
    let token = '';
    if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.substring(7).trim();
    }
    else if (typeof req.query.token === 'string') {
        token = req.query.token.trim();
    }
    if (!token) {
        return res.status(401).json({
            error: 'Unauthorized',
            message: 'Missing Bearer token. Provide header "Authorization: Bearer <token>" or URL parameter "?token=<token>".'
        });
    }
    // 1. Try decoding as JWT Token
    try {
        const decoded = jsonwebtoken_1.default.verify(token, config_1.config.jwtSecret);
        req.user = decoded;
        return next();
    }
    catch (jwtErr) {
        // If not a valid JWT, check if it matches the configured static API token
        if (token === config_1.config.apiBearerToken) {
            req.user = {
                type: 'apiKey',
                role: 'Administrator'
            };
            return next();
        }
        return res.status(403).json({
            error: 'Forbidden',
            message: 'Invalid or expired Bearer token provided.'
        });
    }
}
