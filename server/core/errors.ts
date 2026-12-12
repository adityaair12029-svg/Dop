import type { Response } from 'express';

export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'APPROVAL_REQUIRED'
  | 'EXECUTION_FAILED'
  | 'SERVICE_UNAVAILABLE';

export function sendApiError(
  res: Response,
  status: number,
  code: ApiErrorCode,
  message: string,
  requestId?: string,
  details?: Record<string, unknown>
): void {
  res.status(status).json({
    ok: false,
    error: message,
    code,
    requestId,
    ...(details ?? {}),
  });
}
