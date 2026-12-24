import React, { useCallback, useEffect, useState } from 'react';
import {
  AudioLines,
  Download,
  FolderOpen,
  Home,
  Layers,
  LayoutDashboard,
  Menu,
  Mic,
  Settings,
  SlidersHorizontal,
  Users,
  Video,
  X,
} from 'lucide-react';
import type { AppPage, StudioState, UserSettings } from './types.ts';
import {
  deleteAsset,
  deleteProject,
  fetchStudioState,
  renameProject,
} from './api.ts';
import { ToastStack, type ToastMessage } from './components/Toast.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { TextToSpeechPage } from './pages/TextToSpeechPage.tsx';
import { VideoToTextPage } from './pages/VideoToTextPage.tsx';
import { SpeakersPage } from './pages/SpeakersPage.tsx';
import { VoiceSeparationPage } from './pages/VoiceSeparationPage.tsx';
import { VoiceChangerPage } from './pages/VoiceChangerPage.tsx';
import { ProjectsPage } from './pages/ProjectsPage.tsx';
import { DownloadsPage } from './pages/DownloadsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

const INITIAL_STATE: StudioState = {
  projects: [],
  assets: [],
  history: [],
  settings: {
    defaultFormat: 'mp3',
    defaultVoiceId: 'kore',
    defaultLanguage: 'en-US',
    autoTranscribeOnUpload: true,
    autoExtractSpeakers: true,
    waveformBars: 100,
  },
  stats: {
    totalGenerated: 0,
    totalUploaded: 0,
    totalExtracted: 0,
    totalDownloads: 0,
  },
};

const NAV_ITEMS: Array<{
  id: AppPage;
  label: string;
  icon: React.FC<{ className?: string }>;
  section: 'overview' | 'create' | 'library';
}> = [
  { id: 'home', label: 'Home', icon: Home, section: 'overview' },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, section: 'overview' },
  { id: 'tts', label: 'Text to Speech', icon: Mic, section: 'create' },
  { id: 'video-to-text', label: 'Video to Text', icon: Video, section: 'create' },
  { id: 'speakers', label: 'Speaker Detection', icon: Users, section: 'create' },
  { id: 'separation', label: 'Voice Separation', icon: Layers, section: 'create' },
  { id: 'voice-changer', label: 'Voice Changer', icon: SlidersHorizontal, section: 'create' },
  { id: 'projects', label: 'My Projects', icon: FolderOpen, section: 'library' },
  { id: 'downloads', label: 'Downloads', icon: Download, section: 'library' },
  { id: 'settings', label: 'Settings', icon: Settings, section: 'library' },
];

const VALID_PAGES = new Set<AppPage>(NAV_ITEMS.map((i) => i.id));

function readHashPage(): AppPage {
  const hash = window.location.hash.replace(/^#\/?/, '').trim() as AppPage;
  return VALID_PAGES.has(hash) ? hash : 'home';
}

export default function App() {
  const [page, setPage] = useState<AppPage>(() => readHashPage());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [studioState, setStudioState] = useState<StudioState>(INITIAL_STATE);
  const [loading, setLoading] = useState(true);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [vcAssetId, setVcAssetId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [processingLabel, setProcessingLabel] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, message?: string) => {
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 5000);
    },
    []
  );

  const loadState = useCallback(async () => {
    try {
      const next = await fetchStudioState();
      setStudioState(next);
      setActiveProjectId((curr) =>
        curr && next.projects.some((p) => p.id === curr)
          ? curr
          : next.projects.find((p) => p.type === 'video-transcription')?.id ?? null
      );
    } catch (err) {
      pushToast(
        'error',
        'Could not load workspace',
        err instanceof Error ? err.message : 'Server connection failed.'
      );
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    const onHash = () => setPage(readHashPage());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((nextPage: AppPage) => {
    setPage(nextPage);
    setDrawerOpen(false);
    window.location.hash = nextPage === 'home' ? '' : `#/${nextPage}`;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOpenProject = useCallback(
    (projectId: string, targetPage?: AppPage) => {
      setActiveProjectId(projectId);
      navigate(targetPage || 'video-to-text');
    },
    [navigate]
  );

  const handleSendToVoiceChanger = useCallback(
    (assetId: string) => {
      setVcAssetId(assetId);
      navigate('voice-changer');
    },
    [navigate]
  );

  const handleRenameProject = async (projectId: string, title: string) => {
    try {
      const res = await renameProject(projectId, title);
      setStudioState(res.state);
      pushToast('success', 'Project renamed', title);
    } catch (err) {
      pushToast('error', 'Rename failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    try {
      const res = await deleteProject(projectId);
      setStudioState(res.state);
      if (activeProjectId === projectId) {
        setActiveProjectId(
          res.state.projects.find((p) => p.type === 'video-transcription')?.id ?? null
        );
      }
      pushToast('success', 'Project deleted');
    } catch (err) {
      pushToast('error', 'Delete failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    try {
      const res = await deleteAsset(assetId);
      setStudioState(res.state);
      pushToast('success', 'Recording removed');
    } catch (err) {
      pushToast('error', 'Delete failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleSettingsUpdated = (settings: UserSettings) => {
    setStudioState((prev) => ({ ...prev, settings }));
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === page) ?? NAV_ITEMS[0];

  const renderSidebarLinks = () => {
    const groups: Array<{ title: string; key: 'overview' | 'create' | 'library' }> = [
      { title: 'Overview', key: 'overview' },
      { title: 'Studio Tools', key: 'create' },
      { title: 'Library', key: 'library' },
    ];
    return (
      <div className="space-y-6">
        {groups.map((group) => (
          <div key={group.key}>
            <p className="px-3 mb-2 text-[11px] font-medium text-slate-500">
              {group.title}
            </p>
            <nav className="space-y-0.5" aria-label={group.title}>
              {NAV_ITEMS.filter((i) => i.section === group.key).map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#171E35] text-white'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-violet-400' : 'text-slate-500'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#07090F] text-[#F1F5F9] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 lg:w-64 shrink-0 border-r border-slate-800/80 bg-[#090D18] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-800/80">
          <div className="w-8 h-8 rounded-lg bg-[#7C3AED] flex items-center justify-center shrink-0">
            <AudioLines className="w-4 h-4 text-white" />
          </div>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="text-lg font-bold tracking-tight text-white font-display whitespace-nowrap shrink-0"
          >
            VoiceCraft
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-5">{renderSidebarLinks()}</div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] bg-[#090D18] border-r border-slate-800 h-full flex flex-col">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#7C3AED] flex items-center justify-center shrink-0">
                  <AudioLines className="w-4 h-4 text-white" />
                </div>
                <span className="text-lg font-bold tracking-tight text-white font-display">
                  VoiceCraft
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-5">{renderSidebarLinks()}</div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 border-b border-slate-800/80 bg-[#07090F]/90 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 -ml-2 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800/60"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">VoiceCraft</span>
              <span className="text-slate-700 hidden sm:inline">/</span>
              <span className="font-semibold text-white truncate">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate(page === 'tts' ? 'video-to-text' : 'tts')}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white transition-colors whitespace-nowrap shrink-0"
            >
              {page === 'tts' ? 'Upload Media' : 'New Speech'}
            </button>
          </div>
        </header>

        {/* Global Activity Strip (shown only during active background work) */}
        {(uploadProgress !== null || processingLabel) && page !== 'video-to-text' && page !== 'dashboard' && (
          <div className="px-4 sm:px-6 lg:px-8 py-2.5 bg-[#0E1428] border-b border-violet-500/30 flex items-center justify-between gap-4 text-xs">
            <span className="text-violet-200 truncate">
              {processingLabel || `Uploading media file (${uploadProgress}%)…`}
            </span>
            {uploadProgress !== null && (
              <span className="font-mono tabular-nums text-violet-300 shrink-0">
                {uploadProgress}%
              </span>
            )}
          </div>
        )}

        {/* Active Page Viewport */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {loading ? (
            <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-400">
              <div className="w-7 h-7 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
              <p className="text-sm">Loading VoiceCraft workspace…</p>
            </div>
          ) : (
            <>
              {page === 'home' && <HomePage state={studioState} onNavigate={navigate} />}
              {page === 'dashboard' && (
                <DashboardPage
                  state={studioState}
                  uploadProgress={uploadProgress}
                  processingLabel={processingLabel}
                  onNavigate={navigate}
                  onOpenProject={handleOpenProject}
                />
              )}
              {page === 'tts' && (
                <TextToSpeechPage
                  state={studioState}
                  onStateChange={setStudioState}
                  onToast={pushToast}
                />
              )}
              {page === 'video-to-text' && (
                <VideoToTextPage
                  state={studioState}
                  activeProjectId={activeProjectId}
                  onSelectProject={setActiveProjectId}
                  onStateChange={setStudioState}
                  onUploadProgress={setUploadProgress}
                  onProcessingLabel={setProcessingLabel}
                  onNavigate={navigate}
                  onToast={pushToast}
                />
              )}
              {page === 'speakers' && (
                <SpeakersPage
                  state={studioState}
                  activeProjectId={activeProjectId}
                  onSelectProject={setActiveProjectId}
                  onStateChange={setStudioState}
                  onSendToVoiceChanger={handleSendToVoiceChanger}
                  onNavigate={navigate}
                  onToast={pushToast}
                />
              )}
              {page === 'separation' && (
                <VoiceSeparationPage
                  state={studioState}
                  activeProjectId={activeProjectId}
                  onSelectProject={setActiveProjectId}
                  onStateChange={setStudioState}
                  onProcessingLabel={setProcessingLabel}
                  onNavigate={navigate}
                  onToast={pushToast}
                />
              )}
              {page === 'voice-changer' && (
                <VoiceChangerPage
                  state={studioState}
                  preselectedAssetId={vcAssetId}
                  onStateChange={setStudioState}
                  onNavigate={navigate}
                  onToast={pushToast}
                />
              )}
              {page === 'projects' && (
                <ProjectsPage
                  projects={studioState.projects}
                  activeProjectId={activeProjectId}
                  onOpenProject={handleOpenProject}
                  onRenameProject={handleRenameProject}
                  onDeleteProject={handleDeleteProject}
                  onNavigate={navigate}
                />
              )}
              {page === 'downloads' && (
                <DownloadsPage
                  assets={studioState.assets}
                  onDeleteAsset={handleDeleteAsset}
                  onRefreshState={() => void loadState()}
                />
              )}
              {page === 'settings' && (
                <SettingsPage
                  settings={studioState.settings}
                  onSettingsUpdated={handleSettingsUpdated}
                  onCleared={(nextState) => {
                    setStudioState(nextState);
                    setActiveProjectId(null);
                    setVcAssetId(null);
                  }}
                  onToast={pushToast}
                />
              )}
            </>
          )}
        </main>
      </div>

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
