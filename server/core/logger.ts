import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const SECRET_RE = /(Bearer\s+[A-Za-z0-9._-]+|AIza[0-9A-Za-z-_]{20,}|ya29\.[0-9A-Za-z._-]+)/gi;

export function redactForLog(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.replace(SECRET_RE, '[REDACTED]');
  }
  if (Array.isArray(value)) {
    return value.map(redactForLog);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/token|secret|password|apikey|api_key|authorization/i.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactForLog(v);
      }
    }
    return out;
  }
  return value;
}

export function logEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  details?: Record<string, unknown>
): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(details ? (redactForLog(details) as Record<string, unknown>) : {}),
  };
  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function attachRequestId(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id')?.trim();
  const reqId = incoming && incoming.length <= 64 ? incoming : `req-${crypto.randomUUID().slice(0, 12)}`;
  (req as Request & { requestId?: string }).requestId = reqId;
  res.setHeader('X-Request-Id', reqId);
  next();
}

export function getRequestId(req: Request): string {
  return (req as Request & { requestId?: string }).requestId ?? `req-${crypto.randomUUID().slice(0, 8)}`;
}
