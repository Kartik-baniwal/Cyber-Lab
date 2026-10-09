import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  host: process.env.HOST || '0.0.0.0',
  env: process.env.NODE_ENV || 'development',
  hmacSecret: process.env.HMAC_SECRET || 'cyberrange-super-secret-key-change-in-production',
  sessionTtlMinutes: parseInt(process.env.SESSION_TTL_MINUTES || '60', 10),
  orchestratorType: (process.env.ORCHESTRATOR_TYPE || 'docker') as 'kubernetes' | 'docker' | 'dev-mock',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://cyberrange:secret@localhost:5432/cyberrange_db',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  apiBearerToken: process.env.API_BEARER_TOKEN || 'cyberlab_bearer_token_9f82d1c0',
  jwtSecret: process.env.JWT_SECRET || 'cyberlab_super_secret_jwt_key_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  testUserEmail: process.env.TEST_USER_EMAIL || 'test@cyberlab.local',
  testUserPassword: process.env.TEST_USER_PASSWORD || 'CyberLab@2026!'
};
