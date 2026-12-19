import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
export type AccessConfig = { issuer: string; audience: string; email: string };
const keysets = new Map<string, JWTVerifyGetKey>();
export async function verifyAccess(token: string | undefined, config: AccessConfig, key?: JWTVerifyGetKey): Promise<boolean> {
  if (!token || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(config.issuer) || !config.audience || !config.email) return false;
  try {
    let jwks = key ?? keysets.get(config.issuer);
    if (!jwks) { jwks = createRemoteJWKSet(new URL(`${config.issuer}/cdn-cgi/access/certs`)); keysets.set(config.issuer, jwks); }
    const {payload} = await jwtVerify(token, jwks, {issuer:config.issuer,audience:config.audience,algorithms:['RS256'],requiredClaims:['exp','iat','sub']});
    return payload.email === config.email;
  } catch { return false; }
}
