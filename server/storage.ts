import fs from 'fs';
import path from 'path';
import type {
  MediaAsset,
  ProcessingLogEntry,
  ProjectRecord,
  UserSettings,
} from '../src/types.ts';

export const DATA_ROOT = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_ROOT, 'uploads');
export const MEDIA_DIR = path.join(DATA_ROOT, 'media');
const DB_PATH = path.join(DATA_ROOT, 'db.json');

export interface DatabaseSchema {
  projects: ProjectRecord[];
  assets: MediaAsset[];
  history: ProcessingLogEntry[];
  settings: UserSettings;
  downloadCount: number;
}

const DEFAULT_SETTINGS: UserSettings = {
  defaultFormat: 'mp3',
  defaultVoiceId: 'kore',
  defaultLanguage: 'en-US',
  autoTranscribeOnUpload: true,
  autoExtractSpeakers: true,
  waveformBars: 100,
};

function ensureDirs() {
  fs.mkdirSync(DATA_ROOT, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

export function safeResolve(baseDir: string, filename: string): string {
  if (!filename || filename.includes('\0')) {
    throw new Error('Invalid file path');
  }
  const cleanName = path.basename(filename);
  const resolved = path.resolve(baseDir, cleanName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Path traversal denied');
  }
  return resolved;
}

let cachedDb: DatabaseSchema | null = null;

export function loadDb(): DatabaseSchema {
  ensureDirs();
  if (cachedDb) return cachedDb;
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      cachedDb = {
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        assets: Array.isArray(parsed.assets) ? parsed.assets : [],
        history: Array.isArray(parsed.history) ? parsed.history : [],
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
        downloadCount: typeof parsed.downloadCount === 'number' ? parsed.downloadCount : 0,
      };
      return cachedDb;
    } catch {
      // Recover cleanly with empty DB if corrupted
    }
  }
  cachedDb = {
    projects: [],
    assets: [],
    history: [],
    settings: { ...DEFAULT_SETTINGS },
    downloadCount: 0,
  };
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: DatabaseSchema): void {
  ensureDirs();
  cachedDb = db;
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function getPublicState() {
  const db = loadDb();
  const totalGenerated = db.assets.filter((a) => a.category === 'tts').length;
  const totalUploaded = db.projects.filter((p) => p.type === 'video-transcription').length;
  const totalExtracted = db.assets.filter(
    (a) =>
      a.category === 'extracted' ||
      a.category === 'speaker' ||
      a.category === 'separated' ||
      a.category === 'cleaned' ||
      a.category === 'voice-changed'
  ).length;

  return {
    projects: db.projects,
    assets: db.assets,
    history: db.history.slice(0, 60),
    settings: db.settings,
    stats: {
      totalGenerated,
      totalUploaded,
      totalExtracted,
      totalDownloads: db.downloadCount,
    },
  };
}

export function addHistory(entry: Omit<ProcessingLogEntry, 'id' | 'createdAt'>): ProcessingLogEntry {
  const db = loadDb();
  const full: ProcessingLogEntry = {
    ...entry,
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  db.history.unshift(full);
  if (db.history.length > 200) db.history = db.history.slice(0, 200);
  saveDb(db);
  return full;
}

export function deleteProjectFiles(projectId: string): void {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) return;

  // Delete video upload if any
  if (project.videoUrl) {
    const filename = path.basename(project.videoUrl.split('?')[0]);
    try {
      const p = safeResolve(UPLOADS_DIR, filename);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore missing file
    }
  }

  // Delete assets linked to this project
  const linkedAssets = db.assets.filter((a) => a.projectId === projectId);
  for (const asset of linkedAssets) {
    deleteAssetFiles(asset.id);
  }
  db.assets = db.assets.filter((a) => a.projectId !== projectId);
  db.projects = db.projects.filter((p) => p.id !== projectId);
  saveDb(db);
}

export function deleteAssetFiles(assetId: string): void {
  for (const ext of ['mp3', 'wav']) {
    try {
      const p = safeResolve(MEDIA_DIR, `${assetId}.${ext}`);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore
    }
  }
}

export function getAssetPath(assetId: string, ext: 'mp3' | 'wav'): string {
  return safeResolve(MEDIA_DIR, `${assetId}.${ext}`);
}

export function clearAllStorage(): void {
  ensureDirs();
  for (const dir of [UPLOADS_DIR, MEDIA_DIR]) {
    for (const file of fs.readdirSync(dir)) {
      const full = path.join(dir, file);
      if (fs.statSync(full).isFile()) {
        try {
          fs.unlinkSync(full);
        } catch {
          // ignore
        }
      }
    }
  }
  saveDb({
    projects: [],
    assets: [],
    history: [],
    settings: { ...DEFAULT_SETTINGS },
    downloadCount: 0,
  });
}
