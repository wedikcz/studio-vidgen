'use client';

import React, { useState, useEffect, useMemo, useTransition } from 'react';
import { FolderHeart, History as HistoryIcon } from 'lucide-react';
import Header, { AppNavTab } from '@/components/Header';
import Hero from '@/components/Hero';
import GeneratorStudio from '@/components/GeneratorStudio';
import ToolbarAndChips from '@/components/ToolbarAndChips';
import GalleryGrid from '@/components/GalleryGrid';
import LightboxModal from '@/components/LightboxModal';
import Footer from '@/components/Footer';
import AgeGateModal from '@/components/AgeGateModal';
import AuthModal from '@/components/AuthModal';
import ModerationAdminModal from '@/components/ModerationAdminModal';
import GenerationHistoryTab from '@/components/GenerationHistoryTab';
import DirectorExecutiveChat from '@/components/DirectorExecutiveChat';
import DirectorWorkspace from '@/components/DirectorWorkspace';
import AISuperpowersModal, {
  StudioInjectionPayload,
  SuperpowerTab,
} from '@/components/AISuperpowersModal';
import McpRegistryDashboard from '@/components/McpRegistryDashboard';
import OpenWeightHubModal, { type HubSection } from '@/components/OpenWeightHubModal';
import VidGenStudio from '@/components/VidGenStudio';
import StudioErrorBoundary from '@/components/StudioErrorBoundary';
import { MediaItem, MediaType, SortOption } from '@/lib/types';
import { INITIAL_GALLERY_DATA } from '@/lib/data';
import { useUserLikes } from '@/lib/storageHooks';
import { useAuth, syncSessionFromBackend } from '@/lib/auth';
import {
  checkContentModeration,
  getStoredModerationQueue,
  saveStoredModerationQueue,
  useModerationQueue,
  ModerationLog,
} from '@/lib/moderation';
import { useGenerationHistory, GenerationHistoryEntry } from '@/lib/history';
import { useDirectorProjectStorage } from '@/lib/directorStorage';
import { loadPersistedGalleryItems, persistGalleryItem } from '@/lib/galleryStorage';
import { createSyntheticImageDataUrl } from '@/lib/imageSynth';
import AnimatedTabPanel from '@/components/AnimatedTabPanel';
import { computeTabDirection, type SlideDirection } from '@/lib/tabMotion';

const LEGACY_TAB_ORDER: readonly AppNavTab[] = ['director', 'image', 'video', 'flick', 'gallery', 'mcp'];
const MY_CREATIONS_TABS = ['creations', 'history'] as const;

export default function HomePage() {
  const [showLegacyWorkspace, setShowLegacyWorkspace] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<AppNavTab>('director');
  const [activeMode, setActiveMode] = useState<MediaType>('image');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeTag, setActiveTag] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('likes');
  const [galleryItems, setGalleryItems] = useState<MediaItem[]>(INITIAL_GALLERY_DATA);
  const [likedIds, toggleLike] = useUserLikes();
  const [selectedLightboxItem, setSelectedLightboxItem] = useState<MediaItem | null>(null);

  // Split-screen AI Director workspace state (multi-project localStorage + IndexedDB media)
  const {
    project: directorProject,
    projects: directorProjects,
    activeProjectId: activeDirectorProjectId,
    saveProject: setDirectorProject,
    createProject: createDirectorProject,
    switchProject: switchDirectorProject,
    duplicateProject: duplicateDirectorProject,
    deleteProject: deleteDirectorProject,
    resetProject: resetDirectorProject,
  } = useDirectorProjectStorage();

  // Auth & Moderation Modals state
  const [isAuthOpen, setIsAuthOpen] = useState<boolean>(false);
  const [authDefaultTab, setAuthDefaultTab] = useState<'login' | 'signup'>('login');
  const [isModerationOpen, setIsModerationOpen] = useState<boolean>(false);
  const [isSuperpowersOpen, setIsSuperpowersOpen] = useState<boolean>(false);
  const [superpowersTab, setSuperpowersTab] = useState<SuperpowerTab>('vision');
  const [injectedSuperpower, setInjectedSuperpower] =
    useState<StudioInjectionPayload | null>(null);
  const [isMyCreationsActive, setIsMyCreationsActive] = useState<boolean>(false);
  const [myCreationsTab, setMyCreationsTab] = useState<'creations' | 'history'>('creations');
  const [remixItem, setRemixItem] = useState<MediaItem | null>(null);
  const [remixCounter, setRemixCounter] = useState<number>(0);
  const [isHubModalOpen, setIsHubModalOpen] = useState<boolean>(false);
  const [hubModalSection, setHubModalSection] = useState<HubSection>('models');
  const [hubModalKey, setHubModalKey] = useState<number>(0);

  const openHubTo = (section: HubSection) => {
    setHubModalSection(section);
    setHubModalKey((k) => k + 1);
    setIsHubModalOpen(true);
  };

  const [moderationQueue] = useModerationQueue();
  const { currentUser } = useAuth();
  const {
    history: userHistory,
    addEntry: addHistoryEntry,
    removeEntry: removeHistoryEntry,
    clearHistory: clearUserHistory,
  } = useGenerationHistory(currentUser?.id);
  const [navDirection, setNavDirection] = useState<SlideDirection>(1);
  const [myCreationsDirection, setMyCreationsDirection] = useState<SlideDirection>(1);
  const [, startTransition] = useTransition();

  useEffect(() => {
    void syncSessionFromBackend();
    let cancelled = false;
    void loadPersistedGalleryItems().then((saved) => {
      if (cancelled || saved.length === 0) return;
      setGalleryItems((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        const uniqueSaved = saved.filter((x) => !seen.has(x.id));
        return uniqueSaved.length > 0 ? [...uniqueSaved, ...prev] : prev;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync state with URL hash on load
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash === '#studio' || hash === '#pro' || !hash) {
        setShowLegacyWorkspace(false);
        setIsMyCreationsActive(false);
      } else if (hash === '#director') {
        setShowLegacyWorkspace(true);
        setActiveTab('director');
        setIsMyCreationsActive(false);
      } else if (hash.startsWith('#gallery')) {
        setShowLegacyWorkspace(true);
        setActiveTab('gallery');
        setIsMyCreationsActive(false);
        const urlParams = new URLSearchParams(hash.split('?')[1] || '');
        const q = urlParams.get('q');
        const tag = urlParams.get('tag');
        const order = urlParams.get('orderBy') as SortOption;

        if (q !== null) setSearchQuery(q);
        if (tag !== null) setActiveTag(tag);
        if (order) setSortBy(order);
      } else if (hash.startsWith('#my-creations')) {
        setShowLegacyWorkspace(true);
        setActiveTab('gallery');
        setIsMyCreationsActive(true);
        const urlParams = new URLSearchParams(hash.split('?')[1] || '');
        setMyCreationsTab(urlParams.get('tab') === 'history' ? 'history' : 'creations');
      } else if (hash === '#generate') {
        setShowLegacyWorkspace(true);
        setActiveTab('image');
        setActiveMode('image');
        setIsMyCreationsActive(false);
      } else if (hash === '#video') {
        setShowLegacyWorkspace(true);
        setActiveTab('video');
        setActiveMode('video');
        setIsMyCreationsActive(false);
      } else if (hash === '#flick') {
        setShowLegacyWorkspace(true);
        setActiveTab('flick');
        setActiveMode('flick');
        setIsMyCreationsActive(false);
      } else if (hash === '#mcp' || hash === '#registry') {
        setShowLegacyWorkspace(true);
        setActiveTab('mcp');
        setIsMyCreationsActive(false);
      }
    };

    if (window.location.hash) {
      handleHashChange();
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Update URL hash when search/tag/sort changes
  const updateUrlHash = (q: string, tag: string, sort: SortOption) => {
    startTransition(() => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (tag) params.set('tag', tag);
      if (sort && sort !== 'likes') params.set('orderBy', sort);
      const queryStr = params.toString();
      const newHash = queryStr ? `#gallery?${queryStr}` : '#gallery';
      history.replaceState(null, '', newHash);
    });
  };

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    setIsMyCreationsActive(false);
    updateUrlHash(q, activeTag, sortBy);
  };

  const handleTagChange = (tag: string) => {
    const nextTag = activeTag.toLowerCase() === tag.toLowerCase() ? '' : tag;
    setActiveTag(nextTag);
    setIsMyCreationsActive(false);
    updateUrlHash(searchQuery, nextTag, sortBy);
  };

  const handleSortChange = (sort: SortOption) => {
    setSortBy(sort);
    updateUrlHash(searchQuery, activeTag, sort);
  };

  const handleModeChange = (mode: MediaType) => {
    setActiveMode(mode);
    if (activeTab !== 'gallery' && !isMyCreationsActive) {
      setActiveTab(mode);
    }
    setIsMyCreationsActive(false);
  };

  // Toggle Like with LocalStorage persistence
  const handleToggleLike = (id: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    toggleLike(id);
  };

  // Handle new created item from Studio or AI Director Workspace
  const handleNewGeneration = (newItem: MediaItem, shouldScroll: boolean = true) => {
    const userId = currentUser?.id || 'guest-user';
    const userEmail = currentUser?.email || 'guest@aethercut.studio';
    const timestamp = newItem.timestamp || new Date().toISOString();

    const modResult = checkContentModeration(newItem.prompt, newItem.negativePrompt);
    const itemWithUser: MediaItem = {
      ...newItem,
      userId,
      timestamp,
      moderationStatus: modResult.isFlagged ? 'pending_review' : 'approved',
    };

    if (modResult.isFlagged) {
      const queue = getStoredModerationQueue();
      const newLog: ModerationLog = {
        id: `mod-${Date.now()}`,
        itemId: newItem.id,
        prompt: newItem.prompt,
        negativePrompt: newItem.negativePrompt,
        userId,
        userEmail,
        riskScore: modResult.riskScore,
        reason: modResult.reason,
        status: modResult.status,
        createdAt: 'Just now',
      };
      saveStoredModerationQueue([newLog, ...queue]);
    }

    const fallbackUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/#gallery?item=${newItem.id}`
        : `https://cdn.aethercut.studio/renders/${userId}/${newItem.id}`;

    const finalOutputUrl = newItem.videoUrl || newItem.imageUrl || fallbackUrl;

    addHistoryEntry({
      id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      userId,
      userEmail,
      itemId: newItem.id,
      mediaType: newItem.mediaType,
      prompt: newItem.prompt,
      negativePrompt: newItem.negativePrompt,
      checkpoint: newItem.checkpoint,
      aspectRatio: newItem.aspectRatio,
      resolution: newItem.resolution,
      duration: newItem.duration,
      seed: newItem.seed,
      status: modResult.isFlagged ? 'flagged' : 'completed',
      timestamp,
      outputUrl: finalOutputUrl,
      errorMessage: modResult.isFlagged ? modResult.reason : undefined,
    });

    setGalleryItems((prev) => [itemWithUser, ...prev]);
    void persistGalleryItem(itemWithUser);
    if (shouldScroll) {
      setTimeout(() => {
        document.getElementById('gallerySection')?.scrollIntoView({ behavior: 'smooth' });
      }, 400);
    }
  };

  // Log failed generation attempt in persistent History
  const handleGenerationFailed = (failedAttempt: {
    mode: MediaType;
    prompt: string;
    negativePrompt: string;
    checkpoint: string;
    aspectRatio: string;
    resolution: string;
    errorMessage: string;
  }) => {
    const userId = currentUser?.id || 'guest-user';
    const userEmail = currentUser?.email || 'guest@aethercut.studio';

    addHistoryEntry({
      id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      userId,
      userEmail,
      mediaType: failedAttempt.mode,
      prompt: failedAttempt.prompt,
      negativePrompt: failedAttempt.negativePrompt,
      checkpoint: failedAttempt.checkpoint,
      aspectRatio: failedAttempt.aspectRatio,
      resolution: failedAttempt.resolution,
      status: 'failed',
      timestamp: new Date().toISOString(),
      outputUrl: '',
      errorMessage: failedAttempt.errorMessage,
    });
  };

  // Open a History entry in LightboxModal
  const handleOpenHistoryItem = (entry: GenerationHistoryEntry) => {
    const existing = entry.itemId ? galleryItems.find((g) => g.id === entry.itemId) : undefined;
    if (existing) {
      setSelectedLightboxItem(existing);
      return;
    }

    const reconstructedId = entry.itemId || Date.now();
    const reconstructedHue = reconstructedId % 6;
    const synthesizedPreview =
      entry.mediaType === 'image'
        ? entry.outputUrl.startsWith('data:')
          ? entry.outputUrl
          : createSyntheticImageDataUrl({
              id: reconstructedId,
              prompt: entry.prompt,
              checkpoint: entry.checkpoint,
              aspectRatio: entry.aspectRatio,
              resolution: entry.resolution,
              seed: entry.seed,
              hue: reconstructedHue,
              mediaType: 'image',
            })
        : undefined;

    const reconstructed: MediaItem = {
      id: reconstructedId,
      prompt: entry.prompt,
      negativePrompt: entry.negativePrompt,
      tags: [entry.mediaType, 'history'],
      likes: '1',
      numericLikes: 1,
      hue: reconstructedHue,
      mediaType: entry.mediaType,
      checkpoint: entry.checkpoint,
      aspectRatio: entry.aspectRatio,
      createdAt: new Date(entry.timestamp).toLocaleString(),
      resolution: entry.resolution,
      duration: entry.duration,
      seed: entry.seed,
      videoUrl:
        entry.mediaType !== 'image' && entry.outputUrl.startsWith('blob:')
          ? entry.outputUrl
          : undefined,
      imageUrl: synthesizedPreview,
      userId: entry.userId,
      timestamp: entry.timestamp,
    };

    setSelectedLightboxItem(reconstructed);
  };

  // Filtered & Sorted Gallery list (enforcing Moderation Queue decisions)
  const filteredItems = useMemo(() => {
    const moderationByItemId = new Map<number, ModerationLog['status']>();
    moderationQueue.forEach((log) => {
      if (log.itemId !== undefined && !moderationByItemId.has(log.itemId)) {
        moderationByItemId.set(log.itemId, log.status);
      }
    });

    let list = galleryItems.filter((item) => {
      const queueStatus = moderationByItemId.get(item.id);
      const effectiveStatus = queueStatus || item.moderationStatus || 'approved';
      if (effectiveStatus === 'rejected') return false;
      if (effectiveStatus === 'pending_review') {
        const myId = currentUser?.id || 'guest-user';
        return isMyCreationsActive && item.userId === myId;
      }
      return true;
    });

    if (isMyCreationsActive) {
      const myId = currentUser?.id || 'guest-user';
      list = list.filter((item) => item.userId === myId || item.id % 2 === 0);
    }

    if (activeMode && !isMyCreationsActive && activeTab !== 'director') {
      list = list.filter((item) => item.mediaType === activeMode);
    }

    if (activeTag) {
      const targetTag = activeTag.toLowerCase();
      list = list.filter((item) =>
        item.tags.some((t) => t.toLowerCase() === targetTag || targetTag.includes(t.toLowerCase()))
      );
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (item) =>
          item.prompt.toLowerCase().includes(q) ||
          item.checkpoint.toLowerCase().includes(q) ||
          item.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    const sorted = [...list];
    if (sortBy === 'likes') {
      sorted.sort((a, b) => b.numericLikes - a.numericLikes);
    } else if (sortBy === 'recent') {
      sorted.sort((a, b) => b.id - a.id);
    } else if (sortBy === 'popular') {
      sorted.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }

    return sorted;
  }, [
    galleryItems,
    moderationQueue,
    activeMode,
    activeTag,
    searchQuery,
    sortBy,
    isMyCreationsActive,
    currentUser,
    activeTab,
  ]);

  const scrollToGenerator = () => {
    setIsMyCreationsActive(false);
    setTimeout(() => {
      document.getElementById('generatorStudioSection')?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  const scrollToGallery = () => {
    setTimeout(() => {
      document.getElementById('gallerySection')?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  const switchMyCreationsTab = (subTab: 'creations' | 'history') => {
    setMyCreationsDirection(computeTabDirection(MY_CREATIONS_TABS, myCreationsTab, subTab));
    setIsMyCreationsActive(true);
    setMyCreationsTab(subTab);
    setActiveTab('gallery');
    history.replaceState(
      null,
      '',
      subTab === 'history' ? '#my-creations?tab=history' : '#my-creations'
    );
  };

  const handleNavSelect = (tab: AppNavTab) => {
    setNavDirection(computeTabDirection(LEGACY_TAB_ORDER, activeTab, tab));
    setActiveTab(tab);
    setIsMyCreationsActive(false);
    if (tab === 'director') {
      history.replaceState(null, '', '#director');
    } else if (tab === 'mcp') {
      history.replaceState(null, '', '#mcp');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (tab === 'gallery') {
      history.replaceState(null, '', '#gallery');
      scrollToGallery();
    } else {
      setActiveMode(tab);
      history.replaceState(null, '', `#${tab === 'image' ? 'generate' : tab}`);
      scrollToGenerator();
    }
  };

  if (!showLegacyWorkspace) {
    return (
      <AnimatedTabPanel tabKey="studio-pro-root" direction={-1} distancePx={16}>
        <StudioErrorBoundary>
          <VidGenStudio
            onOpenLegacyView={(view) => {
              setNavDirection(1);
              setShowLegacyWorkspace(true);
              setActiveTab(view);
              setIsMyCreationsActive(false);
              history.replaceState(null, '', `#${view === 'image' ? 'generate' : view}`);
            }}
          />
        </StudioErrorBoundary>
      </AnimatedTabPanel>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-[#f2f2f7] flex flex-col selection:bg-[#e23be2] selection:text-white">
      <div className="w-full bg-[#11111b] border-b border-[#242438] px-4 py-1.5 flex items-center justify-between text-xs">
        <span className="text-[#9a9ab0]">Legacy Workspace View</span>
        <button
          type="button"
          onClick={() => {
            setShowLegacyWorkspace(false);
            history.replaceState(null, '', '#studio');
          }}
          className="font-semibold text-[#e23be2] hover:text-white transition-colors cursor-pointer"
        >
          ← Back to Studio VidGen PRO
        </button>
      </div>

      {/* 18+ Age Gate Modal (legacy Gallery/Generator view) */}
      <AgeGateModal />

      {/* Auth Modal (remounted cleanly on open so defaultTab always takes effect) */}
      {isAuthOpen && (
        <AuthModal
          isOpen={isAuthOpen}
          onClose={() => setIsAuthOpen(false)}
          defaultTab={authDefaultTab}
        />
      )}

      {/* Moderation Admin Dashboard Modal */}
      <ModerationAdminModal
        isOpen={isModerationOpen}
        onClose={() => setIsModerationOpen(false)}
      />

      {/* Unified AI Superpowers Modal */}
      {isSuperpowersOpen && (
        <AISuperpowersModal
          isOpen={isSuperpowersOpen}
          initialTab={superpowersTab}
          onClose={() => setIsSuperpowersOpen(false)}
          project={directorProject}
          onUpdateProject={(next) => setDirectorProject(next)}
          onSendToStudio={(payload) => {
            setInjectedSuperpower(payload);
            setRemixItem(null);
            setRemixCounter((c) => c + 1);
            const targetMode = payload.mode || 'image';
            setActiveMode(targetMode);
            setActiveTab(targetMode);
            setIsMyCreationsActive(false);
            scrollToGenerator();
          }}
        />
      )}

      {/* Sticky 3-Zone Header */}
      <Header
        activeTab={activeTab}
        onSelectTab={handleNavSelect}
        onOpenAuth={(tab) => {
          setAuthDefaultTab(tab);
          setIsAuthOpen(true);
        }}
        onOpenModeration={() => setIsModerationOpen(true)}
        onOpenSuperpowers={() => {
          setSuperpowersTab('vision');
          setIsSuperpowersOpen(true);
        }}
        onSelectMyCreations={(subTab = 'creations') => {
          switchMyCreationsTab(subTab);
          scrollToGallery();
        }}
        isMyCreationsActive={isMyCreationsActive}
        myCreationsTab={myCreationsTab}
        onOpenHub={openHubTo}
      />

      {/* Unified Open-Weight, JWT, MCP & Free Hosting Hub Modal */}
      <OpenWeightHubModal
        key={hubModalKey}
        isOpen={isHubModalOpen}
        initialSection={hubModalSection}
        onClose={() => setIsHubModalOpen(false)}
        onOpenFullRegistry={() => {
          setIsHubModalOpen(false);
          handleNavSelect('mcp');
        }}
      />

      {/* Primary View: Split-Screen Manus-Style AI Director, MCP Registry, OR Studio/Gallery */}
      <AnimatedTabPanel
        tabKey={
          isMyCreationsActive
            ? 'legacy-my-creations'
            : activeTab === 'mcp'
              ? 'legacy-mcp'
              : activeTab === 'director'
                ? 'legacy-director'
                : `legacy-${activeTab}`
        }
        direction={navDirection}
        distancePx={20}
        className="flex-1 flex flex-col"
      >
      {activeTab === 'mcp' && !isMyCreationsActive ? (
        <>
          <main className="flex-1 w-full">
            <McpRegistryDashboard
              onOpenJwtAuth={() => openHubTo('jwt')}
              onOpenBackends={() => openHubTo('backends')}
              onPublishVideo={(item) => handleNewGeneration(item, false)}
            />
          </main>
          <Footer />
        </>
      ) : activeTab === 'director' && !isMyCreationsActive ? (
        <main className="flex-1 w-full max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-12 lg:h-[calc(100vh-4rem)] lg:overflow-hidden border-x border-[#1f1f2d]">
          {/* Left Pane: Conversational AI Director */}
          <div className="lg:col-span-5 lg:h-full lg:overflow-hidden min-h-[540px]">
            <DirectorExecutiveChat
              project={directorProject}
              onProjectUpdate={(next) => setDirectorProject(next)}
              onResetProject={resetDirectorProject}
            />
          </div>

          {/* Right Pane: Live Execution Workspace */}
          <div className="lg:col-span-7 lg:h-full lg:overflow-hidden">
            <DirectorWorkspace
              project={directorProject}
              projects={directorProjects}
              activeProjectId={activeDirectorProjectId}
              onProjectChange={(next) => setDirectorProject(next)}
              onSwitchProject={switchDirectorProject}
              onCreateProject={createDirectorProject}
              onDuplicateProject={duplicateDirectorProject}
              onDeleteProject={deleteDirectorProject}
              onPublishMedia={(item) => handleNewGeneration(item, false)}
              onOpenSuperpowers={(tab = 'vision') => {
                setSuperpowersTab(tab);
                setIsSuperpowersOpen(true);
              }}
              onLogFailedGeneration={(info) =>
                handleGenerationFailed({
                  mode: 'video',
                  prompt: info.prompt,
                  negativePrompt: '',
                  checkpoint: info.checkpoint,
                  aspectRatio: info.aspectRatio,
                  resolution: info.resolution,
                  errorMessage: info.errorMessage,
                })
              }
            />
          </div>
        </main>
      ) : (
        <>
          <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6">
            {!isMyCreationsActive && activeTab !== 'gallery' && (
              <>
                <Hero
                  onGenerateClick={scrollToGenerator}
                  onBrowseClick={scrollToGallery}
                />

                <section id="generatorStudioSection" className="mb-14 scroll-mt-24">
                  <GeneratorStudio
                    key={`${activeMode}-${remixCounter}`}
                    initialMode={activeMode}
                    remixSource={remixItem}
                    galleryAssets={galleryItems}
                    injectedSuperpower={injectedSuperpower}
                    onOpenSuperpowers={(tab = 'vision') => {
                      setSuperpowersTab(tab);
                      setIsSuperpowersOpen(true);
                    }}
                    onGenerationComplete={(item) => handleNewGeneration(item, true)}
                    onGenerationFailed={handleGenerationFailed}
                  />
                </section>
              </>
            )}

            {/* Gallery & My Creations Section */}
            <section id="gallerySection" className="py-8 scroll-mt-20">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-3">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    {isMyCreationsActive
                      ? myCreationsTab === 'history'
                        ? 'My Generation History Log'
                        : 'My Personal Creations & Generations'
                      : 'Community Creations Gallery'}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#9a9ab0]">
                    {isMyCreationsActive
                      ? myCreationsTab === 'history'
                        ? 'Persistent audit log of all generation attempts, timestamps, and final output URLs for your account.'
                        : 'Showing all media items generated and associated with your secure creator account.'
                      : 'Explore trending generations, inspect prompts, copy checkpoint parameters, or remix them directly.'}
                  </p>
                </div>

                {isMyCreationsActive && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center p-1 rounded-xl bg-[#13131c] border border-[#262636]">
                      <button
                        type="button"
                        onClick={() => switchMyCreationsTab('creations')}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          myCreationsTab === 'creations'
                            ? 'bg-[#202030] text-white border border-[#3a3a52]'
                            : 'text-[#9a9ab0] hover:text-white'
                        }`}
                      >
                        <FolderHeart className="w-3.5 h-3.5 text-[#e23be2]" />
                        <span>Creations ({filteredItems.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => switchMyCreationsTab('history')}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          myCreationsTab === 'history'
                            ? 'bg-[#202030] text-white border border-[#3a3a52]'
                            : 'text-[#9a9ab0] hover:text-white'
                        }`}
                      >
                        <HistoryIcon className="w-3.5 h-3.5 text-[#7b5cff]" />
                        <span>History ({userHistory.length})</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsMyCreationsActive(false);
                        history.replaceState(null, '', '#gallery');
                      }}
                      className="px-3 py-2 rounded-xl bg-[#171724] border border-[#262636] text-xs font-bold text-white hover:border-[#e23be2]/50 transition-all cursor-pointer"
                    >
                      View All Community
                    </button>
                  </div>
                )}
              </div>

              <AnimatedTabPanel
                tabKey={isMyCreationsActive ? `subtab-${myCreationsTab}` : 'subtab-community'}
                direction={myCreationsDirection}
                distancePx={16}
              >
              {isMyCreationsActive && myCreationsTab === 'history' ? (
                <GenerationHistoryTab
                  history={userHistory}
                  currentUser={currentUser}
                  onRemoveEntry={removeHistoryEntry}
                  onClearHistory={clearUserHistory}
                  onOpenOutputItem={handleOpenHistoryItem}
                  onRequireAuth={() => {
                    setAuthDefaultTab('login');
                    setIsAuthOpen(true);
                  }}
                />
              ) : (
                <>
                  <ToolbarAndChips
                    activeMode={activeMode}
                    onSelectMode={handleModeChange}
                    searchQuery={searchQuery}
                    onSearchChange={handleSearchChange}
                    sortBy={sortBy}
                    onSortChange={handleSortChange}
                    activeTag={activeTag}
                    onSelectTag={handleTagChange}
                    totalResults={filteredItems.length}
                  />

                  <GalleryGrid
                    items={filteredItems}
                    onSelectItem={(item) => setSelectedLightboxItem(item)}
                    likedIds={likedIds}
                    onToggleLike={handleToggleLike}
                  />
                </>
              )}
              </AnimatedTabPanel>
            </section>
          </main>

          <Footer />
        </>
      )}
      </AnimatedTabPanel>

      {/* Lightbox / Details Modal */}
      <LightboxModal
        key={selectedLightboxItem?.id ?? 'closed'}
        item={selectedLightboxItem}
        onClose={() => setSelectedLightboxItem(null)}
        onLikeToggle={(id) => handleToggleLike(id)}
        isLiked={selectedLightboxItem ? likedIds.has(selectedLightboxItem.id) : false}
        onRemix={(item) => {
          setInjectedSuperpower(null);
          setRemixItem(item);
          setRemixCounter((c) => c + 1);
          setActiveMode(item.mediaType);
          setActiveTab(item.mediaType);
          setIsMyCreationsActive(false);
          scrollToGenerator();
        }}
        onRequireAuth={() => {
          setAuthDefaultTab('login');
          setIsAuthOpen(true);
        }}
      />
    </div>
  );
}
