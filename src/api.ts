import type { MediaAsset, ProjectRecord, StudioState, UserSettings } from './types.ts';

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchStudioState(): Promise<StudioState> {
  const res = await fetch('/api/state');
  return parseJson<StudioState>(res);
}

export async function generateSpeech(payload: {
  text: string;
  voiceId: string;
  language: string;
  styleId: string;
  speed: number;
  pitchSemitones: number;
  volume: number;
  title?: string;
}): Promise<{ asset: MediaAsset; project: ProjectRecord; state: StudioState }> {
  const res = await fetch('/api/tts/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export function uploadMediaFile(
  file: File,
  options: { autoTranscribe?: boolean; language?: string },
  onProgress?: (percent: number) => void
): Promise<{ project: ProjectRecord; asset: MediaAsset; state: StudioState }> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('file', file);
    if (options.autoTranscribe !== undefined) {
      form.append('autoTranscribe', String(options.autoTranscribe));
    }
    if (options.language) {
      form.append('language', options.language);
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}') as {
          project: ProjectRecord;
          asset: MediaAsset;
          state: StudioState;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          reject(new Error(data.error || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error('Invalid server response during upload.'));
      }
    };
    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.send(form);
  });
}

export async function transcribeProject(
  projectId: string,
  language?: string
): Promise<{ project: ProjectRecord; state: StudioState }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/transcribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language }),
  });
  return parseJson(res);
}

export async function renameSpeaker(
  projectId: string,
  speakerId: string,
  customName: string
): Promise<{ project: ProjectRecord; state: StudioState }> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/speakers/${encodeURIComponent(speakerId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customName }),
    }
  );
  return parseJson(res);
}

export async function separateProjectTracks(
  projectId: string
): Promise<{ project: ProjectRecord; state: StudioState }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/separate`, {
    method: 'POST',
  });
  return parseJson(res);
}

export async function transformVoice(payload: {
  assetId: string;
  mode: 'dsp' | 'resynthesize';
  pitchSemitones: number;
  speed: number;
  eqPreset: string;
  targetVoiceId?: string;
  language?: string;
  styleId?: string;
  permissionConfirmed: boolean;
  label?: string;
  overrideText?: string;
}): Promise<{ asset: MediaAsset; state: StudioState }> {
  const res = await fetch('/api/voice-changer/transform', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function renameProject(
  projectId: string,
  title: string
): Promise<{ project: ProjectRecord; state: StudioState }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
  return parseJson(res);
}

export async function deleteProject(projectId: string): Promise<{ state: StudioState }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function deleteAsset(assetId: string): Promise<{ state: StudioState }> {
  const res = await fetch(`/api/assets/${encodeURIComponent(assetId)}`, {
    method: 'DELETE',
  });
  return parseJson(res);
}

export async function updateSettings(
  settings: Partial<UserSettings>
): Promise<{ settings: UserSettings }> {
  const res = await fetch('/api/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  return parseJson(res);
}

export async function clearAllData(): Promise<{ state: StudioState }> {
  const res = await fetch('/api/storage/clear', { method: 'POST' });
  return parseJson(res);
}

export async function fetchDiagnostics(): Promise<import('./types.ts').DiagnosticsReport> {
  const res = await fetch('/api/diagnostics');
  return parseJson(res);
}
