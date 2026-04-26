/**
 * i18n Middleware — Notaly
 *
 * Detects user language from Accept-Language header or authenticated user preference.
 * Attaches `req.language` and `req.t()` to every request.
 */

import { Request, Response, NextFunction } from 'express';
import i18n, { getFixedT } from '../config/i18n.js';
import type { AuthRequest } from './auth.js';

const SUPPORTED = ['fr', 'en'];

export interface I18nRequest extends Request {
  language: string;
  t: ReturnType<typeof getFixedT>;
}

export function i18nMiddleware(req: Request, _res: Response, next: NextFunction) {
  // 1. Check authenticated user preference
  const authReq = req as AuthRequest & I18nRequest;
  let lang = 'fr';

  // 2. Check Accept-Language header
  const acceptLang = req.headers['accept-language'];
  if (acceptLang) {
    const primary = acceptLang.split(',')[0]?.split('-')[0]?.toLowerCase().trim();
    if (primary && SUPPORTED.includes(primary)) {
      lang = primary;
    }
  }

  // 3. Check explicit X-Language header (mobile/client override)
  const xLang = req.headers['x-language'];
  if (typeof xLang === 'string' && SUPPORTED.includes(xLang.toLowerCase())) {
    lang = xLang.toLowerCase();
  }

  authReq.language = lang;
  authReq.t = i18n.getFixedT(lang);
  next();
}
