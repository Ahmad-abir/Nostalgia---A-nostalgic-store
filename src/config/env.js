import dotenv from 'dotenv';

dotenv.config();

function requireEnv(key) {
  const value = process.env[key];
  if (!value || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value.trim();
}

const port = Number(process.env.PORT || 3000);
const dbPort = Number(process.env.DB_PORT || 5432);
const dbPoolMax = Number(process.env.DB_POOL_MAX || 10);
const bcryptRounds = Number(process.env.BCRYPT_ROUNDS || 12);

if (!Number.isInteger(port) || port <= 0) {
  throw new Error('Invalid PORT configuration');
}
if (!Number.isInteger(dbPort) || dbPort <= 0) {
  throw new Error('Invalid DB_PORT configuration');
}
if (!Number.isInteger(dbPoolMax) || dbPoolMax <= 0) {
  throw new Error('Invalid DB_POOL_MAX configuration');
}
if(!Number.isInteger(bcryptRounds) || bcryptRounds <8 || bcryptRounds>15){
  throw new Error('Invalid BCRYPT_ROUNDS configuration (expected 8..15)');
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port,
  db: {
    host: requireEnv('DB_HOST'),
    port: dbPort,
    database: requireEnv('DB_NAME'),
    user: requireEnv('DB_USER'),
    password: requireEnv('DB_PASSWORD'),
    max: dbPoolMax,
  },
  auth:{
    jwtSecret: requireEnv('JWT_SECRET'),
    jwtExpiresIn: (process.env.JWT_EXPIRES_IN || '1h').trim(),
    bcryptRounds,
  },
};
