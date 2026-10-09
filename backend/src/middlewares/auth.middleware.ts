import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';

export interface AuthenticatedRequest extends Request {
  user?: {
    id?: number;
    email?: string;
    name?: string;
    role?: string;
    type?: string;
    [key: string]: any;
  };
}

/**
 * Middleware to enforce Bearer Token authentication.
 * Accepts:
 * 1. Valid JWT token signed with JWT_SECRET (Bearer <jwt> or ?token=<jwt>)
 * 2. Static API_BEARER_TOKEN (Bearer <token> or ?token=<token>)
 */
export function requireBearerToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  let token = '';

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  } else if (typeof req.query.token === 'string') {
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
    const decoded = jwt.verify(token, config.jwtSecret) as any;
    req.user = decoded;
    return next();
  } catch (jwtErr) {
    // If not a valid JWT, check if it matches the configured static API token
    if (token === config.apiBearerToken) {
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
