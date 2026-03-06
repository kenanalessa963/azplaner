import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { db } from './db';

const JWT_SECRET = process.env.JWT_SECRET || 'az-security-plan-secret-key-2024';
const JWT_EXPIRES_IN = '15m';
const REFRESH_TOKEN_EXPIRES_IN = '7d';

export interface JWTPayload {
  userId: string;
  username: string;
  role: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

// Generate access token
export function generateAccessToken(payload: JWTPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

// Generate refresh token
export function generateRefreshToken(): string {
  return jwt.sign(
    { random: Math.random().toString(36).substring(2) },
    JWT_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRES_IN }
  );
}

// Verify access token
export function verifyAccessToken(token: string): JWTPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;
    return decoded;
  } catch {
    return null;
  }
}

// Verify refresh token
export function verifyRefreshToken(token: string): boolean {
  try {
    jwt.verify(token, JWT_SECRET);
    return true;
  } catch {
    return false;
  }
}

// Hash password
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

// Compare password
export async function comparePassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// Save refresh token to database
export async function saveRefreshToken(
  userId: string,
  refreshToken: string
): Promise<void> {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7); // 7 days

  await db.session.create({
    data: {
      userId,
      refreshToken,
      expiresAt,
    },
  });
}

// Validate refresh token from database
export async function validateRefreshToken(
  refreshToken: string
): Promise<string | null> {
  const session = await db.session.findFirst({
    where: {
      refreshToken,
      expiresAt: { gt: new Date() },
    },
  });

  return session?.userId || null;
}

// Delete refresh token (logout)
export async function deleteRefreshToken(refreshToken: string): Promise<void> {
  await db.session.deleteMany({
    where: { refreshToken },
  });
}

// Delete all user sessions
export async function deleteAllUserSessions(userId: string): Promise<void> {
  await db.session.deleteMany({
    where: { userId },
  });
}

// Clean expired sessions
export async function cleanExpiredSessions(): Promise<void> {
  await db.session.deleteMany({
    where: {
      expiresAt: { lt: new Date() },
    },
  });
}

// Get user by credentials
export async function authenticateUser(
  username: string,
  password: string
): Promise<{ id: string; username: string; role: string; fullName: string } | null> {
  const user = await db.user.findUnique({
    where: { username },
  });

  if (!user || !user.isActive) {
    return null;
  }

  const isValid = await comparePassword(password, user.passwordHash);

  if (!isValid) {
    return null;
  }

  // Update last login
  await db.user.update({
    where: { id: user.id },
    data: { lastLogin: new Date() },
  });

  return {
    id: user.id,
    username: user.username,
    role: user.role,
    fullName: user.fullName,
  };
}

// Generate auth tokens
export async function generateAuthTokens(
  userId: string,
  username: string,
  role: string
): Promise<AuthTokens> {
  const accessToken = generateAccessToken({ userId, username, role });
  const refreshToken = generateRefreshToken();

  await saveRefreshToken(userId, refreshToken);

  return {
    accessToken,
    refreshToken,
    expiresIn: 15 * 60, // 15 minutes in seconds
  };
}

// Auth middleware helper for API routes
export async function getAuthUser(
  authHeader: string | null
): Promise<JWTPayload | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.substring(7);
  return verifyAccessToken(token);
}

// Check if user is admin
export function isAdmin(user: JWTPayload | null): boolean {
  return user?.role === 'admin';
}
