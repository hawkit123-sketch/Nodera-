import type { NextFunction, Request as ExpressRequest, Response as ExpressResponse } from 'express';
import {
  createSupabaseContext,
  type SupabaseContext,
  type WithSupabaseConfig,
} from '@supabase/server';

export interface SupabaseStatus {
  configured: boolean;
  hasUrl: boolean;
  hasPublishableKey: boolean;
  hasSecretKey: boolean;
  hasJwksUrl: boolean;
}

export function getSupabaseConfigStatus(): SupabaseStatus {
  const hasUrl = Boolean(process.env.SUPABASE_URL?.trim());
  const hasPublishableKey = Boolean(process.env.SUPABASE_PUBLISHABLE_KEY?.trim());
  const hasSecretKey = Boolean(process.env.SUPABASE_SECRET_KEY?.trim());
  const hasJwksUrl = Boolean(process.env.SUPABASE_JWKS_URL?.trim());

  return {
    configured: hasUrl && (hasPublishableKey || hasSecretKey),
    hasUrl,
    hasPublishableKey,
    hasSecretKey,
    hasJwksUrl,
  };
}

/**
 * Converts an incoming Express Request into a Web API Request suitable for
 * @supabase/server's `createSupabaseContext`.
 */
export function expressToWebRequest(req: ExpressRequest): Request {
  const proto =
    (typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : req.protocol) || 'http';
  const host =
    (typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : req.headers.host) || 'localhost:3000';
  const url = `${proto}://${host}${req.originalUrl || req.url}`;

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      for (const v of value) headers.append(key, v);
    } else if (typeof value === 'string') {
      headers.set(key, value);
    }
  }

  return new Request(url, {
    method: req.method,
    headers,
  });
}

/**
 * Resolves a verified @supabase/server context from an Express request using
 * SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, and SUPABASE_JWKS_URL
 * from server environment variables.
 */
export async function resolveSupabaseContext(
  req: ExpressRequest,
  config: WithSupabaseConfig = { auth: 'user' }
) {
  const webReq = expressToWebRequest(req);
  return createSupabaseContext(webReq, config);
}

/**
 * Express middleware that verifies incoming Supabase credentials with @supabase/server
 * and attaches the resulting context to `res.locals.supabaseCtx`.
 */
export function requireSupabaseAuth(config: WithSupabaseConfig = { auth: 'user' }) {
  return async (req: ExpressRequest, res: ExpressResponse, next: NextFunction) => {
    const status = getSupabaseConfigStatus();
    if (!status.configured) {
      res.status(503).json({
        error: 'Supabase is not configured yet. Please add your Supabase keys in Settings > Secrets.',
      });
      return;
    }

    const { data: ctx, error } = await resolveSupabaseContext(req, config);
    if (error || !ctx) {
      res.status(error?.status ?? 401).json(
        error?.toJSON() ?? { error: 'Authentication required.' }
      );
      return;
    }

    (res.locals as { supabaseCtx?: SupabaseContext }).supabaseCtx = ctx;
    next();
  };
}
