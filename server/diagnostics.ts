import { execFile } from 'child_process';
import fs from 'fs';
import { promisify } from 'util';
import { DATA_ROOT, MEDIA_DIR, UPLOADS_DIR } from './storage.ts';
import { getSupabaseConfigStatus } from './supabase.ts';

const execFileAsync = promisify(execFile);

export type CheckOutcome = 'pass' | 'fail' | 'not_configured' | 'info';

export interface DiagnosticItem {
  id: string;
  label: string;
  category: 'api' | 'database' | 'media' | 'storage' | 'deployment';
  envVars: string[];
  configStatus: CheckOutcome;
  configMessage: string;
  liveTestStatus: CheckOutcome;
  liveTestMessage: string;
  latencyMs?: number;
}

export interface DiagnosticsReport {
  checkedAt: string;
  overallStatus: 'ok' | 'partial' | 'issues';
  items: DiagnosticItem[];
  storageSummary: {
    activeBackend: string;
    supabaseTablesUsed: string[];
    supabaseBucketsUsed: string[];
  };
  vercelRequiredEnvVars: Array<{
    name: string;
    required: boolean;
    purpose: string;
  }>;
}

function isSafeExternalHttpsUrl(raw: string): { ok: boolean; url?: URL; reason?: string } {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, reason: 'Invalid URL format.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'URL must use HTTPS.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '169.254.169.254' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return { ok: false, reason: 'URL host is not an external public endpoint.' };
  }
  return { ok: true, url: parsed };
}

async function testGeminiLive(): Promise<DiagnosticItem> {
  const key = process.env.GEMINI_API_KEY?.trim() || '';
  if (!key) {
    return {
      id: 'gemini',
      label: 'Gemini Audio & Transcription API',
      category: 'api',
      envVars: ['GEMINI_API_KEY'],
      configStatus: 'not_configured',
      configMessage: 'GEMINI_API_KEY is not set in the server environment.',
      liveTestStatus: 'not_configured',
      liveTestMessage: 'Skipped — API key is missing.',
    };
  }

  const start = Date.now();
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
      method: 'GET',
      headers: {
        'x-goog-api-key': key,
        'User-Agent': 'aistudio-build',
      },
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - start;

    if (res.ok) {
      return {
        id: 'gemini',
        label: 'Gemini Audio & Transcription API',
        category: 'api',
        envVars: ['GEMINI_API_KEY'],
        configStatus: 'pass',
        configMessage: 'GEMINI_API_KEY is set on the server.',
        liveTestStatus: 'pass',
        liveTestMessage: `Live API check succeeded (HTTP ${res.status}).`,
        latencyMs,
      };
    }

    const hint =
      res.status === 400 || res.status === 401 || res.status === 403
        ? 'The API key was rejected or lacks permission.'
        : res.status === 429
          ? 'Rate limit or quota reached on the API key.'
          : 'Upstream Gemini endpoint returned an error.';

    return {
      id: 'gemini',
      label: 'Gemini Audio & Transcription API',
      category: 'api',
      envVars: ['GEMINI_API_KEY'],
      configStatus: 'pass',
      configMessage: 'GEMINI_API_KEY is set on the server.',
      liveTestStatus: 'fail',
      liveTestMessage: `Live API check failed (HTTP ${res.status}). ${hint}`,
      latencyMs,
    };
  } catch {
    return {
      id: 'gemini',
      label: 'Gemini Audio & Transcription API',
      category: 'api',
      envVars: ['GEMINI_API_KEY'],
      configStatus: 'pass',
      configMessage: 'GEMINI_API_KEY is set on the server.',
      liveTestStatus: 'fail',
      liveTestMessage: 'Network error or timeout reaching the Gemini API.',
      latencyMs: Date.now() - start,
    };
  }
}

async function testSupabaseAuthJwks(): Promise<DiagnosticItem> {
  const status = getSupabaseConfigStatus();
  const rawUrl = process.env.SUPABASE_URL?.trim() || '';
  const rawJwks = process.env.SUPABASE_JWKS_URL?.trim() || '';

  const envVars = ['SUPABASE_URL', 'SUPABASE_JWKS_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY'];

  if (!rawUrl && !rawJwks) {
    return {
      id: 'supabase_auth',
      label: 'Supabase Auth & JWKS Verification',
      category: 'database',
      envVars,
      configStatus: 'not_configured',
      configMessage: 'Supabase environment variables are not set on this server.',
      liveTestStatus: 'not_configured',
      liveTestMessage: 'Skipped — Supabase URL and JWKS URL are missing.',
    };
  }

  const targetRaw = rawJwks || `${rawUrl.replace(/\/+$/, '')}/auth/v1/.well-known/jwks.json`;
  const validated = isSafeExternalHttpsUrl(targetRaw);
  if (!validated.ok || !validated.url) {
    return {
      id: 'supabase_auth',
      label: 'Supabase Auth & JWKS Verification',
      category: 'database',
      envVars,
      configStatus: 'fail',
      configMessage: validated.reason || 'Invalid Supabase JWKS URL.',
      liveTestStatus: 'fail',
      liveTestMessage: 'Skipped due to invalid URL configuration.',
    };
  }

  const hasBothUrls = status.hasUrl && status.hasJwksUrl;
  const hasAnyKey = status.hasPublishableKey || status.hasSecretKey;
  const configStatus: CheckOutcome = hasBothUrls && hasAnyKey ? 'pass' : 'info';
  const configMessage =
    hasBothUrls && hasAnyKey
      ? 'Supabase URL, JWKS URL, and key variables are present.'
      : `Partial configuration — missing: ${[
          !status.hasUrl ? 'SUPABASE_URL' : null,
          !status.hasJwksUrl ? 'SUPABASE_JWKS_URL' : null,
          !status.hasPublishableKey ? 'SUPABASE_PUBLISHABLE_KEY' : null,
          !status.hasSecretKey ? 'SUPABASE_SECRET_KEY' : null,
        ]
          .filter(Boolean)
          .join(', ')}.`;

  const start = Date.now();
  try {
    const res = await fetch(validated.url.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return {
        id: 'supabase_auth',
        label: 'Supabase Auth & JWKS Verification',
        category: 'database',
        envVars,
        configStatus,
        configMessage,
        liveTestStatus: 'fail',
        liveTestMessage: `JWKS endpoint returned HTTP ${res.status}.`,
        latencyMs,
      };
    }
    const json = (await res.json().catch(() => null)) as { keys?: unknown[] } | null;
    const keyCount = Array.isArray(json?.keys) ? json.keys.length : 0;
    return {
      id: 'supabase_auth',
      label: 'Supabase Auth & JWKS Verification',
      category: 'database',
      envVars,
      configStatus,
      configMessage,
      liveTestStatus: keyCount > 0 ? 'pass' : 'info',
      liveTestMessage:
        keyCount > 0
          ? `JWKS endpoint reachable (${keyCount} signing key(s) returned).`
          : `JWKS endpoint reachable (HTTP ${res.status}), no signing keys listed.`,
      latencyMs,
    };
  } catch {
    return {
      id: 'supabase_auth',
      label: 'Supabase Auth & JWKS Verification',
      category: 'database',
      envVars,
      configStatus,
      configMessage,
      liveTestStatus: 'fail',
      liveTestMessage: 'Network error or timeout reaching the Supabase JWKS endpoint.',
      latencyMs: Date.now() - start,
    };
  }
}

async function testSupabaseRestApi(): Promise<DiagnosticItem> {
  const rawUrl = process.env.SUPABASE_URL?.trim() || '';
  const pubKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || '';
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim() || '';

  const envVars = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY'];

  if (!rawUrl || (!pubKey && !secretKey)) {
    return {
      id: 'supabase_db',
      label: 'Supabase REST / Database Connectivity',
      category: 'database',
      envVars,
      configStatus: 'not_configured',
      configMessage: 'Missing SUPABASE_URL and/or Supabase API key environment variables.',
      liveTestStatus: 'not_configured',
      liveTestMessage: 'Skipped — credentials not set. App currently uses local data/db.json.',
    };
  }

  const baseRest = `${rawUrl.replace(/\/+$/, '')}/rest/v1/`;
  const validated = isSafeExternalHttpsUrl(baseRest);
  if (!validated.ok || !validated.url) {
    return {
      id: 'supabase_db',
      label: 'Supabase REST / Database Connectivity',
      category: 'database',
      envVars,
      configStatus: 'fail',
      configMessage: validated.reason || 'Invalid SUPABASE_URL.',
      liveTestStatus: 'fail',
      liveTestMessage: 'Skipped due to invalid SUPABASE_URL.',
    };
  }

  const probeKey = async (label: string, key: string) => {
    const t0 = Date.now();
    try {
      const headers: Record<string, string> = {
        apikey: key,
        Accept: 'application/json',
      };
      // Only send Authorization Bearer for legacy JWT keys (eyJ...) — new sb_* keys use apikey only
      if (key.startsWith('eyJ')) {
        headers.Authorization = `Bearer ${key}`;
      }
      const res = await fetch(validated.url!.toString(), {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(5000),
      });
      return { label, status: res.status, ok: res.ok, ms: Date.now() - t0 };
    } catch {
      return { label, status: 0, ok: false, ms: Date.now() - t0 };
    }
  };

  const checks = await Promise.all([
    pubKey ? probeKey('Publishable key', pubKey) : null,
    secretKey ? probeKey('Secret key', secretKey) : null,
  ]);
  const results = checks.filter((r): r is NonNullable<typeof r> => r !== null);
  const anyPass = results.some((r) => r.ok);
  const maxMs = Math.max(...results.map((r) => r.ms), 0);

  const detailParts = results.map((r) =>
    r.status === 0
      ? `${r.label}: network error`
      : r.ok
        ? `${r.label}: OK (HTTP ${r.status})`
        : `${r.label}: rejected/restricted (HTTP ${r.status})`
  );

  return {
    id: 'supabase_db',
    label: 'Supabase REST / Database Connectivity',
    category: 'database',
    envVars,
    configStatus: 'pass',
    configMessage: `Configured with ${results.map((r) => r.label.toLowerCase()).join(' & ')} (no tables wired yet).`,
    liveTestStatus: anyPass ? 'pass' : 'fail',
    liveTestMessage: anyPass
      ? `${detailParts.join(' · ')}.`
      : `${detailParts.join(' · ')}. Verify the key matches this Supabase project and is not masked.`,
    latencyMs: maxMs,
  };
}

async function testFfmpeg(): Promise<DiagnosticItem> {
  try {
    const [{ stdout: ffOut }, { stdout: fpOut }] = await Promise.all([
      execFileAsync('ffmpeg', ['-version']),
      execFileAsync('ffprobe', ['-version']),
    ]);
    const ffLine = ffOut.split('\n')[0]?.slice(0, 48) || 'ffmpeg available';
    const fpLine = fpOut.split('\n')[0]?.slice(0, 48) || 'ffprobe available';
    return {
      id: 'ffmpeg',
      label: 'FFmpeg & FFprobe Audio Engine',
      category: 'media',
      envVars: [],
      configStatus: 'pass',
      configMessage: 'System audio/video binaries located.',
      liveTestStatus: 'pass',
      liveTestMessage: `Verified: ${ffLine} / ${fpLine}`,
    };
  } catch {
    return {
      id: 'ffmpeg',
      label: 'FFmpeg & FFprobe Audio Engine',
      category: 'media',
      envVars: [],
      configStatus: 'fail',
      configMessage: 'FFmpeg or FFprobe binary not found on this host.',
      liveTestStatus: 'fail',
      liveTestMessage: 'Audio extraction, MP3 conversion, and stem separation require FFmpeg.',
    };
  }
}

function testLocalStorage(): DiagnosticItem {
  const dirs = [DATA_ROOT, UPLOADS_DIR, MEDIA_DIR];
  try {
    for (const dir of dirs) {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.R_OK | fs.constants.W_OK);
    }
    return {
      id: 'local_storage',
      label: 'Local Workspace Storage (data/)',
      category: 'storage',
      envVars: [],
      configStatus: 'pass',
      configMessage: 'Active backend uses data/db.json, data/uploads/, and data/media/.',
      liveTestStatus: 'pass',
      liveTestMessage: 'Local folders are readable and writable on this host.',
    };
  } catch {
    return {
      id: 'local_storage',
      label: 'Local Workspace Storage (data/)',
      category: 'storage',
      envVars: [],
      configStatus: 'fail',
      configMessage: 'Local storage directories are not writable.',
      liveTestStatus: 'fail',
      liveTestMessage: 'Cannot write projects or media files to disk on this host.',
    };
  }
}

function checkVercelReadiness(): DiagnosticItem {
  const hasVercelJson = fs.existsSync('vercel.json');
  return {
    id: 'vercel',
    label: 'Vercel Deployment Readiness',
    category: 'deployment',
    envVars: ['APP_URL'],
    configStatus: hasVercelJson ? 'info' : 'fail',
    configMessage: hasVercelJson
      ? 'vercel.json detected, but verify serverless limits.'
      : 'No vercel.json or serverless api/ handlers found; app runs as a long-lived Express server (server.ts).',
    liveTestStatus: 'info',
    liveTestMessage:
      'Configuration check only. Standard Vercel serverless lacks FFmpeg, caps uploads at ~4.5 MB, and has ephemeral disk storage.',
  };
}

export async function runDiagnostics(): Promise<DiagnosticsReport> {
  const [gemini, supabaseAuth, supabaseDb, ffmpeg] = await Promise.all([
    testGeminiLive(),
    testSupabaseAuthJwks(),
    testSupabaseRestApi(),
    testFfmpeg(),
  ]);
  const localStorage = testLocalStorage();
  const vercel = checkVercelReadiness();

  const items = [gemini, supabaseAuth, supabaseDb, ffmpeg, localStorage, vercel];
  const hasFail = items.some((i) => i.liveTestStatus === 'fail');
  const hasUnconfigured = items.some(
    (i) => i.configStatus === 'not_configured' || i.configStatus === 'fail'
  );

  return {
    checkedAt: new Date().toISOString(),
    overallStatus: hasFail ? 'issues' : hasUnconfigured ? 'partial' : 'ok',
    items,
    storageSummary: {
      activeBackend: 'Local JSON database (data/db.json) + local disk (data/uploads/, data/media/)',
      supabaseTablesUsed: [],
      supabaseBucketsUsed: [],
    },
    vercelRequiredEnvVars: [
      {
        name: 'GEMINI_API_KEY',
        required: true,
        purpose: 'Text-to-Speech, audio transcription, speaker diarization, and AI voice re-synthesis.',
      },
      {
        name: 'SUPABASE_URL',
        required: true,
        purpose: 'Supabase project URL for authentication and future database/storage queries.',
      },
      {
        name: 'SUPABASE_PUBLISHABLE_KEY',
        required: true,
        purpose: 'Supabase publishable key used by @supabase/server.',
      },
      {
        name: 'SUPABASE_SECRET_KEY',
        required: true,
        purpose: 'Server-only Supabase secret key (never expose to client or VITE_*).',
      },
      {
        name: 'SUPABASE_JWKS_URL',
        required: true,
        purpose: 'Supabase Auth JWKS endpoint for server-side JWT verification.',
      },
      {
        name: 'APP_URL',
        required: false,
        purpose: 'Public base URL of your deployed site.',
      },
    ],
  };
}
