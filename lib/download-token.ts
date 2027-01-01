import { createHmac, timingSafeEqual } from "crypto";

const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set");
  return s;
};

const TTL_MS = 10 * 60 * 1000; // 10 minutes

/** Short-lived token authorizing a proxied file download for one track. */
export function signDownloadToken(trackId: string): string {
  const exp = Date.now() + TTL_MS;
  const sig = createHmac("sha256", secret())
    .update(`${trackId}:${exp}`)
    .digest("base64url");
  return `${exp}.${sig}`;
}

export function verifyDownloadToken(trackId: string, token: string): boolean {
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const expected = createHmac("sha256", secret())
    .update(`${trackId}:${exp}`)
    .digest("base64url");
  try {
    return timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}
