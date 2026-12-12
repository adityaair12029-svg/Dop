import crypto from 'node:crypto';

const ephemeralVaultKey = crypto.randomBytes(32);

function getVaultEncryptionKey(): Buffer {
  const raw = process.env['ELDORADO_ENCRYPTION_KEY']?.trim();
  if (raw && raw.length >= 16) {
    return crypto.createHash('sha256').update(raw, 'utf8').digest();
  }
  return ephemeralVaultKey;
}

export interface EncryptedTokenBlob {
  iv: string;
  tag: string;
  ciphertext: string;
  encryptedAt: string;
}

export function encryptSecretPayload(plainJson: Record<string, unknown>): EncryptedTokenBlob {
  const key = getVaultEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const serialized = JSON.stringify(plainJson);
  const encrypted = Buffer.concat([cipher.update(serialized, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
    encryptedAt: new Date().toISOString(),
  };
}

export function decryptSecretPayload<T = Record<string, unknown>>(blob: EncryptedTokenBlob | undefined): T | null {
  if (!blob) return null;
  try {
    const key = getVaultEncryptionKey();
    const iv = Buffer.from(blob.iv, 'base64');
    const tag = Buffer.from(blob.tag, 'base64');
    const data = Buffer.from(blob.ciphertext, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted) as T;
  } catch {
    return null;
  }
}

export function verifyWebhookHmacSignature(params: {
  payload: string;
  signatureHeader?: string;
  timestampHeader?: string;
  secret?: string;
  maxAgeMs?: number;
}): { verified: boolean; reason?: string } {
  const secret = params.secret?.trim() || process.env['WEBHOOK_SIGNING_SECRET']?.trim();
  if (!secret) {
    return { verified: false, reason: 'WEBHOOK_SIGNING_SECRET is not configured on the server.' };
  }
  if (!params.signatureHeader) {
    return { verified: false, reason: 'Missing webhook signature header.' };
  }
  if (params.timestampHeader) {
    const ts = Number(params.timestampHeader);
    const ageMs = Math.abs(Date.now() - (ts < 1e12 ? ts * 1000 : ts));
    if (!Number.isFinite(ageMs) || ageMs > (params.maxAgeMs ?? 5 * 60 * 1000)) {
      return { verified: false, reason: 'Webhook timestamp outside allowed replay window.' };
    }
  }
  const cleanSig = params.signatureHeader.replace(/^sha256=/i, '').trim();
  const expected = crypto.createHmac('sha256', secret).update(params.payload, 'utf8').digest('hex');
  const a = Buffer.from(cleanSig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { verified: false, reason: 'Webhook HMAC signature verification failed.' };
  }
  return { verified: true };
}
