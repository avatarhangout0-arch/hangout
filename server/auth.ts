import jwt from 'jsonwebtoken';

/**
 * Stateless device sessions.
 *
 * A device gets a signed token on first launch, no password and no email. The
 * token carries the user id and role; anything that needs identity verifies the
 * signature, so no session table is required to run a single instance.
 */

export type Role = 'user' | 'moderator';

export interface SessionClaims {
  sub: string;
  role: Role;
  name?: string;
}

export const TOKEN_TTL_SECONDS = 60 * 60 * 12;
export const MIN_SECRET_LENGTH = 16;
export const DEV_SECRET = 'dev-only-secret-change-me';

export function assertSecret(secret: string): void {
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`Session secret must be at least ${MIN_SECRET_LENGTH} characters.`);
  }
}

export function signSession(claims: SessionClaims, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): string {
  assertSecret(secret);
  // `sub` lives in the payload only: passing it as an option as well makes
  // jsonwebtoken throw "payload already has an sub property".
  return jwt.sign({ sub: claims.sub, role: claims.role, name: claims.name, iat: nowSeconds }, secret, {
    algorithm: 'HS256',
    expiresIn: TOKEN_TTL_SECONDS,
  });
}

export function verifySession(token: string, secret: string): SessionClaims | null {
  if (!token || token.length > 4096) return null;
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    if (!decoded.sub || (decoded.role !== 'user' && decoded.role !== 'moderator')) return null;
    return { sub: decoded.sub, role: decoded.role, name: typeof decoded.name === 'string' ? decoded.name : undefined };
  } catch {
    return null;
  }
}

/**
 * Fails closed: a production process without a configured secret refuses to
 * start instead of signing sessions with the public development constant.
 */
export function resolveSecret(explicit?: string, env: NodeJS.ProcessEnv = process.env): string {
  const secret = explicit ?? env.SESSION_SECRET;
  if (secret) {
    assertSecret(secret);
    return secret;
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET is required in production.');
  }
  return DEV_SECRET;
}

/** `Authorization: Bearer <token>` only; query tokens are limited to WebSocket upgrades. */
export function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+([A-Za-z0-9._-]+)$/i.exec(header.trim());
  return match ? match[1] : null;
}
