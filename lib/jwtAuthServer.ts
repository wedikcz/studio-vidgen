import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

export type TokenScope =
  | 'mcp:read'
  | 'mcp:execute'
  | 'osint:read'
  | 'ai:generate'
  | 'stream:read'
  | 'webhook:write'
  | 'admin';

export const ALL_SCOPES: TokenScope[] = [
  'mcp:read',
  'mcp:execute',
  'osint:read',
  'ai:generate',
  'stream:read',
  'webhook:write',
];

export interface V10User {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  passwordHash: string;
  salt: string;
  createdAt: string;
}

export interface JwtClaims {
  sub: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  scopes: TokenScope[];
  typ: 'access' | 'refresh';
  jti: string;
  iat: number;
  exp: number;
}

export interface ScopedApiTokenRecord {
  id: string;
  ownerId: string;
  name: string;
  tokenHash: string;
  prefix: string;
  scopes: TokenScope[];
  createdAt: string;
  expiresAt: string;
  revoked: boolean;
}

export interface AuthContext {
  userId: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  scopes: TokenScope[];
  method: 'cookie-jwt' | 'bearer-jwt' | 'scoped-token';
  jti?: string;
  exp?: number;
}

export const ACCESS_COOKIE_NAME = 'pw_v10_access';
export const REFRESH_COOKIE_NAME = 'pw_v10_refresh';

const ACCESS_TTL_SEC = 15 * 60; // 15 minutes
const REFRESH_TTL_SEC = 7 * 24 * 60 * 60; // 7 days

const globalForAuth = globalThis as unknown as {
  __v10Users?: Map<string, V10User>;
  __v10RevokedJtis?: Set<string>;
  __v10ActiveRefreshJtis?: Map<string, string>; // jti -> userId
  __v10ScopedTokens?: Map<string, ScopedApiTokenRecord>;
  __v10SigningSecret?: string;
};

// In-memory signing secret fallback shared across route bundles (never hardcoded; set JWT_SECRET in production)
const RUNTIME_SIGNING_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : (globalForAuth.__v10SigningSecret ??= crypto.randomBytes(32).toString('hex'));

const usersByEmail = (globalForAuth.__v10Users ??= new Map<string, V10User>());
const revokedJtis = (globalForAuth.__v10RevokedJtis ??= new Set<string>());
const activeRefreshJtis = (globalForAuth.__v10ActiveRefreshJtis ??= new Map<string, string>());
const scopedTokens = (globalForAuth.__v10ScopedTokens ??= new Map<string, ScopedApiTokenRecord>());

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function signHmac(data: string): string {
  return base64UrlEncode(
    crypto.createHmac('sha256', RUNTIME_SIGNING_SECRET).update(data).digest()
  );
}

export function hashPasswordScrypt(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash: derived, salt: usedSalt };
}

export function verifyPasswordScrypt(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function signJwt(claims: Omit<JwtClaims, 'iat' | 'exp' | 'jti'>, ttlSec: number): {
  token: string;
  claims: JwtClaims;
} {
  const now = Math.floor(Date.now() / 1000);
  const jti = crypto.randomBytes(12).toString('hex');
  const fullClaims: JwtClaims = {
    ...claims,
    jti,
    iat: now,
    exp: now + ttlSec,
  };
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(JSON.stringify(fullClaims));
  const signature = signHmac(`${header}.${payload}`);
  return {
    token: `${header}.${payload}.${signature}`,
    claims: fullClaims,
  };
}

export function verifyJwt(token: string, expectedType?: 'access' | 'refresh'): JwtClaims | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const expectedSig = signHmac(`${headerB64}.${payloadB64}`);
    const a = Buffer.from(sigB64);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const header = JSON.parse(base64UrlDecode(headerB64)) as { alg?: string; typ?: string };
    if (header.alg !== 'HS256') return null;

    const claims = JSON.parse(base64UrlDecode(payloadB64)) as JwtClaims;
    const now = Math.floor(Date.now() / 1000);
    if (!claims.exp || claims.exp < now) return null;
    if (expectedType && claims.typ !== expectedType) return null;
    if (claims.jti && revokedJtis.has(claims.jti)) return null;
    if (claims.typ === 'refresh' && !activeRefreshJtis.has(claims.jti)) return null;
    return claims;
  } catch {
    return null;
  }
}

export function issueTokenPair(user: Pick<V10User, 'id' | 'email' | 'name' | 'role'>): {
  accessToken: string;
  refreshToken: string;
  accessClaims: JwtClaims;
  refreshClaims: JwtClaims;
} {
  const scopes: TokenScope[] =
    user.role === 'admin' ? [...ALL_SCOPES, 'admin'] : [...ALL_SCOPES];

  const access = signJwt(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      scopes,
      typ: 'access',
    },
    ACCESS_TTL_SEC
  );

  const refresh = signJwt(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      scopes,
      typ: 'refresh',
    },
    REFRESH_TTL_SEC
  );

  activeRefreshJtis.set(refresh.claims.jti, user.id);

  return {
    accessToken: access.token,
    refreshToken: refresh.token,
    accessClaims: access.claims,
    refreshClaims: refresh.claims,
  };
}

export function revokeTokenJti(jti?: string) {
  if (!jti) return;
  revokedJtis.add(jti);
  activeRefreshJtis.delete(jti);
}

export function registerV10User(params: {
  email: string;
  password: string;
  name?: string;
}): { ok: true; user: V10User } | { ok: false; error: string } {
  const email = params.email.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return { ok: false, error: 'Valid email address is required.' };
  }
  if (!params.password || params.password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters long.' };
  }
  if (usersByEmail.has(email)) {
    return { ok: false, error: 'Account already exists for this email.' };
  }

  const { hash, salt } = hashPasswordScrypt(params.password);
  const isFirstUser = usersByEmail.size === 0;
  const user: V10User = {
    id: `u_${crypto.randomBytes(8).toString('hex')}`,
    email,
    name: params.name?.trim() || email.split('@')[0],
    role: isFirstUser ? 'admin' : 'user',
    passwordHash: hash,
    salt,
    createdAt: new Date().toISOString(),
  };

  usersByEmail.set(email, user);
  return { ok: true, user };
}

export function authenticateV10Password(email: string, password: string): V10User | null {
  const cleanEmail = email.trim().toLowerCase();
  const user = usersByEmail.get(cleanEmail);
  if (!user) return null;
  return verifyPasswordScrypt(password, user.passwordHash, user.salt) ? user : null;
}

export function findV10UserById(userId: string): V10User | null {
  for (const user of usersByEmail.values()) {
    if (user.id === userId) return user;
  }
  return null;
}

function hashScopedToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createScopedToken(params: {
  ownerId: string;
  name: string;
  scopes: TokenScope[];
  ttlHours: number;
}): { rawToken: string; record: ScopedApiTokenRecord } {
  const safeScopes = params.scopes.filter((s) => ALL_SCOPES.includes(s));
  const finalScopes: TokenScope[] = safeScopes.length > 0 ? safeScopes : ['mcp:read', 'osint:read'];
  const rawToken = `sc_${crypto.randomBytes(24).toString('hex')}`;
  const ttlHours = Math.min(Math.max(params.ttlHours || 24, 1), 24 * 30);
  const record: ScopedApiTokenRecord = {
    id: `tok_${crypto.randomBytes(6).toString('hex')}`,
    ownerId: params.ownerId,
    name: params.name.trim().slice(0, 60) || 'Scoped Agent Token',
    tokenHash: hashScopedToken(rawToken),
    prefix: `${rawToken.slice(0, 10)}…`,
    scopes: finalScopes,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + ttlHours * 3600 * 1000).toISOString(),
    revoked: false,
  };
  scopedTokens.set(record.id, record);
  return { rawToken, record };
}

export function listScopedTokensForOwner(ownerId: string): ScopedApiTokenRecord[] {
  return Array.from(scopedTokens.values()).filter((t) => t.ownerId === ownerId);
}

export function revokeScopedToken(ownerId: string, tokenId: string): boolean {
  const tok = scopedTokens.get(tokenId);
  if (!tok || tok.ownerId !== ownerId) return false;
  tok.revoked = true;
  return true;
}

export function safeDecodeCookie(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function isSameOriginSafe(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers.get('x-requested-with')) return true;
  const origin = req.headers.get('origin');
  if (!origin) return true; // non-browser curl/API clients
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function verifyAuthRequest(
  req: NextRequest,
  requiredScope?: TokenScope
): { ok: true; auth: AuthContext } | { ok: false; status: number; error: string } {
  const authHeader = req.headers.get('authorization');

  // 1. Authorization: Bearer <jwt | scoped-token>
  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.startsWith('sc_')) {
      const hash = hashScopedToken(bearer);
      const now = Date.now();
      for (const tok of scopedTokens.values()) {
        if (tok.revoked) continue;
        if (new Date(tok.expiresAt).getTime() < now) continue;
        const a = Buffer.from(tok.tokenHash, 'hex');
        const b = Buffer.from(hash, 'hex');
        if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
          if (requiredScope && !tok.scopes.includes(requiredScope) && !tok.scopes.includes('admin')) {
            return {
              ok: false,
              status: 403,
              error: `Scoped token missing required scope: ${requiredScope}`,
            };
          }
          const owner = findV10UserById(tok.ownerId);
          return {
            ok: true,
            auth: {
              userId: tok.ownerId,
              email: owner?.email || 'scoped@local',
              name: tok.name,
              role: owner?.role || 'user',
              scopes: tok.scopes,
              method: 'scoped-token',
              exp: Math.floor(new Date(tok.expiresAt).getTime() / 1000),
            },
          };
        }
      }
      return { ok: false, status: 401, error: 'Invalid, expired, or revoked scoped Bearer token.' };
    }

    const claims = verifyJwt(bearer, 'access');
    if (!claims) {
      return { ok: false, status: 401, error: 'Invalid or expired JWT access token.' };
    }
    if (requiredScope && !claims.scopes.includes(requiredScope) && !claims.scopes.includes('admin')) {
      return { ok: false, status: 403, error: `Missing required JWT scope: ${requiredScope}` };
    }
    return {
      ok: true,
      auth: {
        userId: claims.sub,
        email: claims.email,
        name: claims.name,
        role: claims.role,
        scopes: claims.scopes,
        method: 'bearer-jwt',
        jti: claims.jti,
        exp: claims.exp,
      },
    };
  }

  // 2. HttpOnly Cookie JWT (access token)
  const cookieToken = req.cookies.get(ACCESS_COOKIE_NAME)?.value;
  if (cookieToken) {
    if (!isSameOriginSafe(req)) {
      return { ok: false, status: 403, error: 'Cross-origin mutation blocked (CSRF check).' };
    }
    const claims = verifyJwt(cookieToken, 'access');
    if (!claims) {
      return { ok: false, status: 401, error: 'Session JWT expired. Call /api/v10/auth/refresh.' };
    }
    if (requiredScope && !claims.scopes.includes(requiredScope) && !claims.scopes.includes('admin')) {
      return { ok: false, status: 403, error: `Missing required scope: ${requiredScope}` };
    }
    return {
      ok: true,
      auth: {
        userId: claims.sub,
        email: claims.email,
        name: claims.name,
        role: claims.role,
        scopes: claims.scopes,
        method: 'cookie-jwt',
        jti: claims.jti,
        exp: claims.exp,
      },
    };
  }

  return { ok: false, status: 401, error: 'Authentication required (JWT cookie or Bearer token).' };
}

export function setAuthCookies(res: NextResponse, accessToken: string, refreshToken: string) {
  const accessCookie = `${ACCESS_COOKIE_NAME}=${encodeURIComponent(accessToken)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${ACCESS_TTL_SEC}`;
  const refreshCookie = `${REFRESH_COOKIE_NAME}=${encodeURIComponent(refreshToken)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${REFRESH_TTL_SEC}`;
  res.headers.append('Set-Cookie', accessCookie);
  res.headers.append('Set-Cookie', refreshCookie);
}

export function clearAuthCookies(res: NextResponse) {
  res.headers.append(
    'Set-Cookie',
    `${ACCESS_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
  );
  res.headers.append(
    'Set-Cookie',
    `${REFRESH_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
  );
}
