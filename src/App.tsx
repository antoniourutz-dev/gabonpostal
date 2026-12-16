import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crown,
  Download,
  Eye,
  FolderOpen,
  Home,
  LayoutGrid,
  Maximize2,
  PanelRight,
  Play,
  Redo2,
  Save,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  UserRound,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  createDefaultAnimation,
  createEmptyDocument,
  type ActiveCanvasMode,
  type EditorToolTab,
  type Language,
  type PhotoItem,
  type PhotoMaskType,
  type ProjectDocument,
  type SceneChoreographyId,
  type ShapeItem,
  type StoredProjectMeta,
  type StudioTheme,
  type SvgAssetItem,
  type TextItem,
} from './types/document';
import { applySceneChoreography } from './engine/animationEngine';
import { TRANSLATIONS } from './i18n/translations';
import { getAssetById, type SvgAssetManifestEntry } from './assets/svgLibrary';
import { TEMPLATES_CATALOG, type TemplateDefinition } from './templates/templatesCatalog';
import {
  alignSelectedItems,
  commitHistory,
  createHistory,
  deserializeProject,
  distributeSelectedItems,
  duplicateSelectedItems,
  groupSelectedItems,
  moveItemLayer,
  redoHistory,
  serializeProject,
  undoHistory,
  ungroupSelectedItems,
  type AlignMode,
  type HistoryState,
} from './engine/documentOps';
import {
  applyQuickMagicAction,
  createCraftsWorkshopDoc,
  createSnowglobeWorkshopDoc,
  createSnowmanWorkshopDoc,
  createSurpriseGiftWorkshopDoc,
  createTreeWorkshopDoc,
  type QuickMagicAction,
} from './engine/magicComposer';
import {
  deleteProjectFromDb,
  duplicateProjectInDb,
  listStoredProjects,
  loadProjectFromDb,
  renameProjectInDb,
  saveProjectToDb,
} from './storage/projectDb';
import { downloadBlob, generateProjectThumbnail } from './export/exportEngine';
import { audioEngine } from './audio/audioEngine';
import { WelcomeScreen } from './components/WelcomeScreen';
import { CanvasStage, type BrushSettings } from './components/CanvasStage';
import { LeftToolPanel } from './components/LeftToolPanel';
import { RightInspector } from './components/RightInspector';
import { BottomTimelinePanel } from './components/BottomTimelinePanel';
import { ExportModal, PreviewModal, ProjectsModal } from './components/Modals';

export default function App() {
  const autostart =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1';

  const [view, setView] = useState<'welcome' | 'editor'>(autostart ? 'editor' : 'welcome');
  const [lang, setLang] = useState<Language>('es');
  const [theme, setTheme] = useState<StudioTheme>('magic');
  const [history, setHistory] = useState<HistoryState>(() =>
    createHistory(TEMPLATES_CATALOG[0].build())
  );

  const doc = history.present;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<EditorToolTab>('templates');
  const [elemCategoryPreset, setElemCategoryPreset] = useState<
    'all' | 'accessories' | 'trees' | 'ornaments' | 'lights' | 'gifts' | 'scenes' | 'sweets' | 'crafts'
  >('all');
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 1024
  );
  const [rightInspectorOpen, setRightInspectorOpen] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 1200
  );
  const [bottomPanelOpen, setBottomPanelOpen] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [activeMode, setActiveMode] = useState<ActiveCanvasMode>('select');
  const [zoom, setZoom] = useState<number>(0.68);
  const [timeSec, setTimeSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [shakeBoost, setShakeBoost] = useState<number>(0);
  const [saveFeedback, setSaveFeedback] = useState<boolean>(false);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('gabon_favorites') || '["char_olentzero","tree_classic_fir","star_bethlehem"]');
    } catch {
      return ['char_olentzero', 'tree_classic_fir', 'star_bethlehem'];
    }
  });

  const [brush, setBrush] = useState<BrushSettings>({
    drawTool: 'pencil',
    magicBrush: 'garland',
    shapeKind: 'star',
    color: '#DFC075',
    secondaryColor: '#B91C2E',
    size: 16,
    opacity: 1,
    texture: 0.45,
    smoothing: 0.65,
    symmetric: false,
    density: 1.0,
    lightsOn: true,
    blinkSpeed: 1.4,
  });

  const [savedProjects, setSavedProjects] = useState<StoredProjectMeta[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showProjects, setShowProjects] = useState(false);

  const t = TRANSLATIONS[lang];

  // Apply Elegant vs Magic visual theme class on root html element
  useEffect(() => {
    document.documentElement.classList.toggle('theme-elegant', theme === 'elegant');
  }, [theme]);

  // Load saved projects metadata from IndexedDB on startup
  const refreshProjects = useCallback(async () => {
    const list = await listStoredProjects();
    setSavedProjects(list);
  }, []);

  useEffect(() => {
    refreshProjects();
  }, [refreshProjects]);

  // Auto-save debounced into IndexedDB while in editor
  const autoSaveTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (view !== 'editor') return;
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = window.setTimeout(async () => {
      try {
        const thumb = generateProjectThumbnail(doc);
        await saveProjectToDb(doc, thumb);
        refreshProjects();
      } catch {
        // Ignore silent autosave failure in private mode
      }
    }, 1800);
    return () => {
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    };
  }, [doc, view, refreshProjects]);

  // Common Animation Clock loop
  const playStartRef = useRef<number>(0);
  useEffect(() => {
    if (!isPlaying) {
      audioEngine.stopAll();
      return;
    }
    playStartRef.current = performance.now() - timeSec * 1000;
    if (doc.audio.syncWithAnimation) {
      audioEngine.startMixPlayback(doc.audio, doc.duration);
    }

    let rafId = 0;
    const loop = (now: number) => {
      const elapsed = ((now - playStartRef.current) / 1000) % doc.duration;
      setTimeSec(elapsed);
      setShakeBoost((s) => (s > 0.02 ? s * 0.985 : 0));
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      audioEngine.stopAll();
    };
  }, [isPlaying, doc.duration]);

  // Gentle snowglobe shake decay even when paused
  useEffect(() => {
    if (shakeBoost <= 0.02 || isPlaying) return;
    const id = window.setInterval(() => {
      setShakeBoost((s) => (s <= 0.03 ? 0 : s * 0.92));
      setTimeSec((tNow) => (tNow + 0.05) % doc.duration);
    }, 45);
    return () => window.clearInterval(id);
  }, [shakeBoost, isPlaying, doc.duration]);

  const updateDoc = useCallback(
    (updater: (prev: ProjectDocument) => ProjectDocument, recordHistory = true) => {
      setHistory((prev) => {
        const nextDoc = updater(prev.present);
        return recordHistory ? commitHistory(prev, nextDoc) : { ...prev, present: nextDoc };
      });
    },
    []
  );

  const loadNewDocument = useCallback((newDoc: ProjectDocument, initialTab?: EditorToolTab, initialMode?: ActiveCanvasMode) => {
    setHistory(createHistory(newDoc));
    setSelectedIds([]);
    setTimeSec(0);
    setIsPlaying(false);
    if (initialTab) {
      setActiveTab(initialTab);
      if (typeof window === 'undefined' || window.innerWidth >= 1024) {
        setLeftDrawerOpen(true);
      } else {
        setLeftDrawerOpen(false);
      }
    }
    setActiveMode(initialMode || 'select');
    setView('editor');
  }, []);

  const handleManualSave = useCallback(async () => {
    const thumb = generateProjectThumbnail(doc);
    await saveProjectToDb(doc, thumb);
    await refreshProjects();
    audioEngine.playUiSfx('chime', doc.audio.sfxEnabled);
    setSaveFeedback(true);
    window.setTimeout(() => setSaveFeedback(false), 1800);
  }, [doc, refreshProjects]);

  const handleUndo = useCallback(() => {
    setHistory((h) => undoHistory(h));
    setSelectedIds([]);
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((h) => redoHistory(h));
    setSelectedIds([]);
  }, []);

  const handleDuplicate = useCallback(() => {
    if (selectedIds.length === 0) return;
    let created: string[] = [];
    updateDoc((prev) => {
      const res = duplicateSelectedItems(prev.items, selectedIds);
      created = res.newIds;
      return { ...prev, items: res.items };
    });
    setSelectedIds(created);
  }, [selectedIds, updateDoc]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const set = new Set(selectedIds);
    updateDoc((prev) => ({
      ...prev,
      items: prev.items.filter((i) => !set.has(i.id)),
    }));
    setSelectedIds([]);
  }, [selectedIds, updateDoc]);

  const handleFitZoom = useCallback(() => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    let availW: number;
    let availH: number;
    if (w >= 1024) {
      availW = w - (leftDrawerOpen ? 366 : 78) - (rightInspectorOpen ? 268 : 0) - 96;
      availH = h - 52 - (bottomPanelOpen ? 224 : 40) - 104;
    } else if (w >= 768) {
      availW = w - 78 - 52;
      availH = h - 52 - (bottomPanelOpen ? 224 : 40) - 82;
    } else {
      availW = w - 24;
      availH = h - 52 - 56 - 28;
    }
    const fit = Math.min(availW / doc.width, availH / doc.height, 1.15);
    setZoom(Math.max(0.22, Number(fit.toFixed(2))));
  }, [leftDrawerOpen, rightInspectorOpen, bottomPanelOpen, doc.width, doc.height]);

  // Global keyboard shortcuts inside Editor (including arrow nudging & 0 fit zoom)
  useEffect(() => {
    if (view !== 'editor') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicate();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleManualSave();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          handleDeleteSelected();
        }
      } else if (
        selectedIds.length > 0 &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 12 : 2;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const set = new Set(selectedIds);
        updateDoc((prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            set.has(it.id) && !it.locked ? { ...it, x: it.x + dx, y: it.y + dy } : it
          ),
        }));
      } else if (e.key === '0' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleFitZoom();
      } else if (e.key.toLowerCase() === 'p' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    view,
    handleUndo,
    handleRedo,
    handleDuplicate,
    handleManualSave,
    handleDeleteSelected,
    handleFitZoom,
    selectedIds,
    updateDoc,
  ]);

  const handleAddSvgAsset = (entry: SvgAssetManifestEntry, dropPos?: { x: number; y: number }) => {
    const vb = entry.viewBox.split(' ').map(Number);
    const ratio = (vb[3] || 200) / (vb[2] || 200);
    const w =
      entry.category === 'frames'
        ? Math.round(doc.width * 0.92)
        : entry.category === 'accessories'
        ? 195
        : entry.imageUrl && !entry.isCharacter
        ? 270
        : entry.imageUrl
        ? 250
        : 220;
    const h = entry.category === 'frames' ? Math.round(doc.height * 0.9) : Math.round(w * ratio);
    const x = dropPos ? Math.round(dropPos.x - w / 2) : Math.round((doc.width - w) / 2);
    const y = dropPos ? Math.round(dropPos.y - h / 2) : Math.round((doc.height - h) / 2);
    const item: SvgAssetItem = {
      id: `svg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: lang === 'eu' ? entry.nameEu : lang === 'en' ? entry.nameEn : entry.name,
      type: 'svg',
      assetId: entry.id,
      x,
      y,
      width: w,
      height: h,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      visible: true,
      locked: false,
      colorOverrides: {},
      animation: createDefaultAnimation(),
    };
    updateDoc((prev) => ({ ...prev, items: [...prev.items, item] }));
    setSelectedIds([item.id]);
    setActiveMode('select');
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setRightInspectorOpen(true);
    } else if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setLeftDrawerOpen(false);
    }
    audioEngine.playUiSfx('click', doc.audio.sfxEnabled);
  };

  const handleAddText = (preset?: Partial<TextItem>) => {
    const w = preset?.width || 620;
    const h = preset?.height || 100;
    const item: TextItem = {
      id: `txt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: (preset?.text || 'Dedicatoria').slice(0, 22),
      type: 'text',
      text: '¡Feliz Navidad!',
      x: preset?.x ?? Math.round((doc.width - w) / 2),
      y: preset?.y ?? Math.round((doc.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      visible: true,
      locked: false,
      fontFamily: 'Playfair Display',
      fontSize: 64,
      fontWeight: '700',
      fontStyle: 'normal',
      fill: '#FAF7F0',
      align: 'center',
      letterSpacing: 1,
      lineHeight: 1.2,
      strokeColor: '#0E2F24',
      strokeWidth: 0,
      curveRadius: 0,
      textEffect: 'none',
      animation: createDefaultAnimation(),
      ...preset,
    };
    updateDoc((prev) => ({ ...prev, items: [...prev.items, item] }));
    setSelectedIds([item.id]);
    setActiveMode('select');
    setRightInspectorOpen(true);
    audioEngine.playUiSfx('click', doc.audio.sfxEnabled);
  };

  const handleAddPhoto = (assetKey: string, dataUrl: string, mask: PhotoMaskType, name = 'Fotografía') => {
    const size = 340;
    const photo: PhotoItem = {
      id: `pho_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name,
      type: 'photo',
      assetKey,
      dataUrl,
      x: Math.round((doc.width - size) / 2),
      y: Math.round((doc.height - size) / 2),
      width: size,
      height: mask === 'bauble' ? size + 28 : size,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      visible: true,
      locked: false,
      mask,
      baubleCapColor: '#DFC075',
      frameStyle: mask === 'none' ? 'polaroid' : 'gold',
      frameColor: '#DFC075',
      borderWidth: 4,
      cropX: 0,
      cropY: 0,
      cropZoom: 1,
      filters: { brightness: 0, contrast: 0, saturation: 0, grayscale: false, sepia: false },
      animation: createDefaultAnimation(),
    };
    updateDoc((prev) => ({ ...prev, items: [...prev.items, photo] }));
    setSelectedIds([photo.id]);
    setActiveMode('select');
    setRightInspectorOpen(true);
    audioEngine.playUiSfx('chime', doc.audio.sfxEnabled);
  };

  const handleAddCollage = (cols: number) => {
    const gap = 28;
    const totalW = doc.width - 180;
    const cellW = Math.round((totalW - gap * (cols - 1)) / cols);
    const cellH = Math.round(cellW * 1.1);
    const startY = Math.round((doc.height - cellH) / 2);
    const frames: ShapeItem[] = [];
    for (let i = 0; i < cols; i++) {
      frames.push({
        id: `col_${Date.now().toString(36)}_${i}`,
        name: `Marco foto ${i + 1}`,
        type: 'shape',
        shapeKind: 'rect',
        x: 90 + i * (cellW + gap),
        y: startY,
        width: cellW,
        height: cellH,
        rotation: i % 2 === 0 ? -2 : 2,
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
        visible: true,
        locked: false,
        fill: '#FAF5EB',
        stroke: '#DFC075',
        strokeWidth: 6,
        cornerRadius: 14,
        craftMaterial: 'cardstock',
        animation: createDefaultAnimation(),
      });
    }
    updateDoc((prev) => ({ ...prev, items: [...prev.items, ...frames] }));
  };

  const handleLaunchWorkshop = (w: 'tree' | 'snowman' | 'snowglobe' | 'surprise' | 'crafts') => {
    const builders = {
      tree: createTreeWorkshopDoc,
      snowman: createSnowmanWorkshopDoc,
      snowglobe: createSnowglobeWorkshopDoc,
      surprise: createSurpriseGiftWorkshopDoc,
      crafts: createCraftsWorkshopDoc,
    };
    loadNewDocument(builders[w](), w === 'crafts' ? 'frames' : 'elements', 'select');
    audioEngine.playUiSfx('magic', true);
  };

  const handleQuickMagic = (action: QuickMagicAction) => {
    updateDoc((prev) => applyQuickMagicAction(prev, action, lang));
    audioEngine.playUiSfx('magic', doc.audio.sfxEnabled);
  };

  const handleToggleFavorite = (assetId: string) => {
    setFavorites((prev) => {
      const next = prev.includes(assetId) ? prev.filter((id) => id !== assetId) : [...prev, assetId];
      try {
        localStorage.setItem('gabon_favorites', JSON.stringify(next));
      } catch {
        // Ignore storage quota
      }
      return next;
    });
  };

  const handleApplyChoreography = (preset: SceneChoreographyId) => {
    updateDoc((prev) => applySceneChoreography(prev, preset));
    setTimeSec(0);
    setIsPlaying(preset !== 'clear');
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setLeftDrawerOpen(false);
    }
    audioEngine.playUiSfx('magic', doc.audio.sfxEnabled);
  };

  const handlePreviewMotion = () => {
    setTimeSec(0);
    setIsPlaying(true);
  };

  useEffect(() => {
    if (view !== 'editor') return;
    handleFitZoom();
    window.addEventListener('resize', handleFitZoom);
    return () => window.removeEventListener('resize', handleFitZoom);
  }, [view, handleFitZoom]);

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // ================= WELCOME SCREEN =================
  if (view === 'welcome') {
    return (
      <>
        <WelcomeScreen
          lang={lang}
          theme={theme}
          onChangeLang={setLang}
          onChangeTheme={setTheme}
          savedProjects={savedProjects}
          onCreateBlank={() => loadNewDocument(createEmptyDocument({ name: 'Mi Postal Navideña' }), 'elements')}
          onOpenTemplates={() => loadNewDocument(TEMPLATES_CATALOG[0].build(), 'templates')}
          onStartFreeDraw={() =>
            loadNewDocument(
              createEmptyDocument({
                name: 'Dibujo Navideño Libre',
                background: { kind: 'paper', color: '#FAF6EE', color2: '#EFE8D8', angle: 135, texture: 'paper', textureOpacity: 0.45 },
              }),
              'draw',
              'draw'
            )
          }
          onStartWorkshop={handleLaunchWorkshop}
          onStartPhotoCard={() => {
            const photoTpl = TEMPLATES_CATALOG.find((tpl) => tpl.id === 'tpl_foto_bola') || TEMPLATES_CATALOG[0];
            loadNewDocument(photoTpl.build(), 'photos');
          }}
          onOpenProjects={() => setShowProjects(true)}
          onSelectTemplate={(tpl) => loadNewDocument(tpl.build(), 'elements')}
        />
        {showProjects && (
          <ProjectsModal
            lang={lang}
            projects={savedProjects}
            currentProjectId={doc.id}
            onClose={() => setShowProjects(false)}
            onOpenProject={async (id) => {
              const loaded = await loadProjectFromDb(id);
              if (loaded) {
                loadNewDocument(loaded);
                setShowProjects(false);
              }
            }}
            onDuplicateProject={async (id) => {
              await duplicateProjectInDb(id);
              refreshProjects();
            }}
            onRenameProject={async (id, newName) => {
              await renameProjectInDb(id, newName);
              refreshProjects();
            }}
            onDeleteProject={async (id) => {
              await deleteProjectFromDb(id);
              refreshProjects();
            }}
            onExportCurrentJson={() => {
              const blob = new Blob([serializeProject(doc)], { type: 'application/json' });
              downloadBlob(blob, `${doc.name || 'proyecto'}.gabon.json`);
            }}
            onImportProjectJson={(text) => {
              try {
                const parsed = deserializeProject(text);
                loadNewDocument(parsed);
                setShowProjects(false);
              } catch {
                // Ignore invalid JSON file
              }
            }}
          />
        )}
      </>
    );
  }

  // ================= MAIN CREATIVE STUDIO EDITOR =================
  return (
    <div
      className="h-screen w-screen overflow-hidden flex flex-col"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
      data-testid="studio-editor"
    >
      {/* COMPACT TOP BAR */}
      <header
        className="h-[52px] shrink-0 px-2 sm:px-3 flex items-center justify-between gap-1 sm:gap-3 border-b z-20"
        style={{ backgroundColor: 'var(--bg-topbar)', borderColor: 'var(--border-subtle)', color: 'var(--text-on-dark)' }}
      >
        {/* Left: Home + Brand + Project Name */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 sm:min-w-0">
          <button
            type="button"
            onClick={() => setView('welcome')}
            aria-label={t.home}
            title={t.home}
            className="flex items-center gap-2 p-1.5 sm:px-2 sm:py-1.5 rounded-lg hover:bg-white/10 transition-colors shrink-0"
          >
            <Home className="w-4 h-4 text-[#DFC075]" />
            <span className="font-display text-sm font-bold tracking-tight hidden sm:inline whitespace-nowrap">
              GABON STUDIO
            </span>
          </button>

          <span className="hidden sm:block w-px h-5 bg-white/15 shrink-0" />

          <input
            type="text"
            aria-label="Nombre del proyecto"
            value={doc.name}
            onChange={(e) => updateDoc((prev) => ({ ...prev, name: e.target.value }), false)}
            className="hidden sm:block bg-transparent text-xs sm:text-sm font-medium px-2 py-1 rounded-md border border-transparent hover:border-white/20 focus:border-[#DFC075] focus:outline-none w-36 sm:w-48 truncate"
          />

          <button
            type="button"
            onClick={() => setShowProjects(true)}
            aria-label={t.projectsTitle}
            title={t.projectsTitle}
            className="hidden sm:inline-flex p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white shrink-0"
          >
            <FolderOpen className="w-4 h-4" />
          </button>
        </div>

        {/* Center: Undo/Redo + Save + Zoom + Magia Navideña */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.past.length === 0}
            aria-label={t.undo}
            title={`${t.undo} (Ctrl+Z)`}
            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 transition-colors"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={history.future.length === 0}
            aria-label={t.redo}
            title={`${t.redo} (Ctrl+Y)`}
            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 transition-colors"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleManualSave}
            aria-label={t.save}
            className="inline-flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-medium hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 text-[#DFC075]" />
            <span className="hidden md:inline">{saveFeedback ? t.saved : t.save}</span>
          </button>

          <span className="w-px h-5 bg-white/15 mx-1 hidden md:block" />

          <div className="hidden md:flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.1).toFixed(2))))}
              aria-label="Alejar zoom"
              className="p-1.5 rounded-lg hover:bg-white/10"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFitZoom}
              title={t.fitScreen}
              className="px-2 py-1 rounded-md text-xs font-mono-tabular hover:bg-white/10 min-w-[48px]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.1).toFixed(2))))}
              aria-label="Acercar zoom"
              className="p-1.5 rounded-lg hover:bg-white/10"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFullscreen}
              aria-label={t.fullscreen}
              title={t.fullscreen}
              className="p-1.5 rounded-lg hover:bg-white/10"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleQuickMagic('surprise')}
            aria-label={t.magicButton}
            className="ml-0.5 sm:ml-1 inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#DFC075]/20 text-[#F4D98E] hover:bg-[#DFC075]/30 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{t.magicButton}</span>
          </button>
        </div>

        {/* Right: Theme + Lang + Inspector Toggle + Preview + Export */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setTheme((th) => (th === 'magic' ? 'elegant' : 'magic'))}
            className="hidden xl:inline-flex px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white/10 hover:bg-white/15 whitespace-nowrap"
          >
            {theme === 'magic' ? t.modeMagic : t.modeElegant}
          </button>

          <select
            aria-label="Idioma de la interfaz"
            value={lang}
            onChange={(e) => setLang(e.target.value as Language)}
            className="px-1 sm:px-1.5 py-1 rounded-md text-xs bg-white/10 text-white border border-white/15 cursor-pointer"
          >
            <option value="eu" className="text-black">EU</option>
            <option value="es" className="text-black">ES</option>
            <option value="en" className="text-black">EN</option>
          </select>

          <button
            type="button"
            onClick={() => setRightInspectorOpen((v) => !v)}
            aria-label="Mostrar u ocultar panel derecho"
            title={t.inspectorTitle}
            className={`hidden md:inline-flex p-1.5 rounded-lg transition-colors ${
              rightInspectorOpen ? 'bg-white/15 text-[#DFC075]' : 'hover:bg-white/10'
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setShowPreview(true);
            }}
            aria-label={t.preview}
            className="inline-flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/15 transition-colors whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.preview}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setShowExport(true);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
            style={{ backgroundColor: '#DFC075', color: '#0E2F24' }}
          >
            <Download className="w-3.5 h-3.5" />
            {t.export}
          </button>
        </div>
      </header>

      {/* MIDDLE WORKSPACE: Left Rail+Drawer | Central Canvas | Right Inspector */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <LeftToolPanel
          lang={lang}
          doc={doc}
          activeTab={activeTab}
          drawerOpen={leftDrawerOpen}
          onSelectTab={(tab) => {
            if (activeTab === tab && leftDrawerOpen) {
              setLeftDrawerOpen(false);
            } else {
              setActiveTab(tab);
              setLeftDrawerOpen(true);
              if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                setRightInspectorOpen(false);
              }
              if (tab === 'draw') setActiveMode('draw');
              else if (tab === 'magic') setActiveMode('magic');
              else if (activeMode === 'draw' || activeMode === 'magic') setActiveMode('select');
            }
          }}
          onToggleDrawer={() => setLeftDrawerOpen((v) => !v)}
          activeMode={activeMode}
          onChangeMode={setActiveMode}
          brush={brush}
          onChangeBrush={(patch) => setBrush((b) => ({ ...b, ...patch }))}
          selectedIds={selectedIds}
          onApplyTemplate={(tpl: TemplateDefinition) => loadNewDocument(tpl.build())}
          onUpdateDocument={(u) => updateDoc(u, true)}
          onAddSvgAsset={handleAddSvgAsset}
          onAddText={handleAddText}
          onAddPhoto={handleAddPhoto}
          onAddCollage={handleAddCollage}
          onLaunchWorkshop={handleLaunchWorkshop}
          onQuickMagic={handleQuickMagic}
          onApplyChoreography={handleApplyChoreography}
          elemCategoryPreset={elemCategoryPreset}
          favorites={favorites}
          onToggleFavorite={handleToggleFavorite}
        />

        <CanvasStage
          doc={doc}
          selectedIds={selectedIds}
          onSelectIds={setSelectedIds}
          onUpdateDocument={updateDoc}
          activeMode={activeMode}
          brush={brush}
          onPickColor={(hex) => {
            setBrush((b) => ({ ...b, color: hex }));
            setActiveMode('draw');
          }}
          zoom={zoom}
          onZoomChange={setZoom}
          onFitZoom={handleFitZoom}
          showGrid={showGrid}
          onToggleGrid={() => setShowGrid((g) => !g)}
          timeSec={timeSec}
          isPlaying={isPlaying}
          shakeBoost={shakeBoost}
          onShakeGlobe={() => {
            setShakeBoost(1.25);
            audioEngine.playUiSfx('snow', doc.audio.sfxEnabled);
          }}
          onToggleLights={() => {
            updateDoc((prev) => ({
              ...prev,
              effects: { ...prev.effects, lightsOn: !prev.effects.lightsOn },
              items: prev.items.map((it) =>
                it.type === 'magic' ? { ...it, lightsOn: !prev.effects.lightsOn } : it
              ),
            }));
            audioEngine.playUiSfx('chime', doc.audio.sfxEnabled);
          }}
          onTriggerSurprisePreview={() => {
            setTimeSec(0);
            setIsPlaying(true);
          }}
          onDuplicate={handleDuplicate}
          onDelete={handleDeleteSelected}
          onGroup={() => updateDoc((prev) => ({ ...prev, items: groupSelectedItems(prev.items, selectedIds) }))}
          onUngroup={() => updateDoc((prev) => ({ ...prev, items: ungroupSelectedItems(prev.items, selectedIds) }))}
          onMoveLayer={(dir) => {
            if (selectedIds[0]) {
              updateDoc((prev) => ({ ...prev, items: moveItemLayer(prev.items, selectedIds[0], dir) }));
            }
          }}
          onFlip={(axis) => {
            const set = new Set(selectedIds);
            updateDoc((prev) => ({
              ...prev,
              items: prev.items.map((it) => {
                if (!set.has(it.id)) return it;
                if (it.type === 'svg') {
                  return axis === 'x' ? { ...it, flipX: !it.flipX } : { ...it, flipY: !it.flipY };
                }
                return axis === 'x' ? { ...it, scaleX: -it.scaleX } : { ...it, scaleY: -it.scaleY };
              }),
            }));
          }}
          onToggleLock={() => {
            const set = new Set(selectedIds);
            updateDoc((prev) => ({
              ...prev,
              items: prev.items.map((it) => (set.has(it.id) ? { ...it, locked: !it.locked } : it)),
            }));
          }}
          onDropAsset={(assetId, cx, cy) => {
            const entry = getAssetById(assetId);
            if (entry) handleAddSvgAsset(entry, { x: cx, y: cy });
          }}
          onQuickDockAction={(action) => {
            if (action === 'characters') {
              setActiveTab('characters');
              setLeftDrawerOpen(true);
              setActiveMode('select');
            } else if (action === 'accessories') {
              setActiveTab('elements');
              setElemCategoryPreset('accessories');
              setLeftDrawerOpen(true);
              setActiveMode('select');
            } else if (action === 'lightsBrush') {
              setActiveTab('magic');
              setLeftDrawerOpen(true);
              setBrush((b) => ({ ...b, magicBrush: 'garland' }));
              setActiveMode((m) => (m === 'magic' ? 'select' : 'magic'));
            } else if (action === 'snow') {
              updateDoc((prev) => ({
                ...prev,
                effects: { ...prev.effects, snow: prev.effects.snow > 0 ? 0 : 0.65 },
              }));
              audioEngine.playUiSfx('snow', doc.audio.sfxEnabled);
            } else if (action === 'greeting') {
              handleAddText({
                text: lang === 'eu' ? 'Gabon Zoriontsuak!' : lang === 'en' ? 'Merry Christmas!' : '¡Feliz Navidad!',
                fontFamily: 'Great Vibes',
                fontSize: 82,
                fill: '#F7D070',
                textEffect: 'gold',
                y: 120,
              });
            } else if (action === 'magic') {
              handleQuickMagic('surprise');
            }
          }}
          t={{
            shakeGlobe: t.shakeGlobe,
            toggleLights: t.toggleLights,
            openGiftPreview: t.openGiftPreview,
          }}
        />

        <RightInspector
          lang={lang}
          doc={doc}
          selectedIds={selectedIds}
          open={rightInspectorOpen}
          onClose={() => setRightInspectorOpen(false)}
          onUpdateDocument={(u) => updateDoc(u, true)}
          onAlign={(mode: AlignMode) =>
            updateDoc((prev) => ({
              ...prev,
              items: alignSelectedItems(prev.items, selectedIds, mode, prev.width, prev.height),
            }))
          }
          onDistribute={(axis) =>
            updateDoc((prev) => ({
              ...prev,
              items: distributeSelectedItems(prev.items, selectedIds, axis),
            }))
          }
          onPreviewMotion={handlePreviewMotion}
          onDeleteSelected={handleDeleteSelected}
          onDuplicateSelected={handleDuplicate}
          onClearCanvas={() => {
            updateDoc((prev) => ({ ...prev, items: [] }));
            setSelectedIds([]);
          }}
        />
      </div>

      {/* COLLAPSIBLE BOTTOM PANEL: LAYERS & TIMELINE */}
      <BottomTimelinePanel
        lang={lang}
        doc={doc}
        selectedIds={selectedIds}
        open={bottomPanelOpen}
        onToggleOpen={() => setBottomPanelOpen((v) => !v)}
        timeSec={timeSec}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onSeek={(sec) => {
          setIsPlaying(false);
          setTimeSec(sec);
        }}
        onChangeDuration={(d) => updateDoc((prev) => ({ ...prev, duration: d }))}
        onSelectId={(id) => {
          setSelectedIds([id]);
          setActiveMode('select');
        }}
        onToggleVisibility={(id) =>
          updateDoc((prev) => ({
            ...prev,
            items: prev.items.map((it) => (it.id === id ? { ...it, visible: !it.visible } : it)),
          }))
        }
        onToggleLock={(id) =>
          updateDoc((prev) => ({
            ...prev,
            items: prev.items.map((it) => (it.id === id ? { ...it, locked: !it.locked } : it)),
          }))
        }
        onMoveLayer={(id, dir) =>
          updateDoc((prev) => ({ ...prev, items: moveItemLayer(prev.items, id, dir) }))
        }
        onDeleteLayer={(id) => {
          updateDoc((prev) => ({ ...prev, items: prev.items.filter((it) => it.id !== id) }));
          setSelectedIds((prev) => prev.filter((x) => x !== id));
        }}
      />

      {/* MOBILE THUMB-ZONE BOTTOM STUDIO BAR (< 768px; 52px top + 56px bottom = 108px / 844px = 12.8% <= 15% cap) */}
      <nav
        aria-label="Barra móvil del estudio"
        data-testid="mobile-studio-bar"
        className="md:hidden h-[56px] shrink-0 border-t grid grid-cols-5 z-40"
        style={{ backgroundColor: 'var(--bg-rail)', borderColor: 'var(--border-subtle)', color: 'var(--text-on-dark)' }}
      >
        <button
          type="button"
          onClick={() => {
            setRightInspectorOpen(false);
            if (leftDrawerOpen && activeTab !== 'characters' && activeTab !== 'animate' && !(activeTab === 'elements' && elemCategoryPreset === 'accessories')) {
              setLeftDrawerOpen(false);
            } else {
              setActiveTab('templates');
              setLeftDrawerOpen(true);
            }
          }}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            leftDrawerOpen && activeTab !== 'characters' && activeTab !== 'animate' && !(activeTab === 'elements' && elemCategoryPreset === 'accessories')
              ? 'text-[#DFC075] font-semibold'
              : 'text-[#D6E0DC]'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Taller</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setRightInspectorOpen(false);
            if (leftDrawerOpen && activeTab === 'characters') {
              setLeftDrawerOpen(false);
            } else {
              setActiveTab('characters');
              setLeftDrawerOpen(true);
            }
          }}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            leftDrawerOpen && activeTab === 'characters' ? 'text-[#DFC075] font-semibold' : 'text-[#D6E0DC]'
          }`}
        >
          <UserRound className="w-4 h-4" />
          <span>Personajes</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setRightInspectorOpen(false);
            if (leftDrawerOpen && activeTab === 'elements' && elemCategoryPreset === 'accessories') {
              setLeftDrawerOpen(false);
            } else {
              setActiveTab('elements');
              setElemCategoryPreset('accessories');
              setLeftDrawerOpen(true);
            }
          }}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            leftDrawerOpen && activeTab === 'elements' && elemCategoryPreset === 'accessories'
              ? 'text-[#DFC075] font-semibold'
              : 'text-[#D6E0DC]'
          }`}
        >
          <Crown className="w-4 h-4" />
          <span>Accesorios</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setRightInspectorOpen(false);
            if (leftDrawerOpen && activeTab === 'animate') {
              setLeftDrawerOpen(false);
            } else {
              setActiveTab('animate');
              setLeftDrawerOpen(true);
            }
          }}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            leftDrawerOpen && activeTab === 'animate' ? 'text-[#DFC075] font-semibold' : 'text-[#D6E0DC]'
          }`}
        >
          <Play className="w-4 h-4" />
          <span>Animar</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setLeftDrawerOpen(false);
            setRightInspectorOpen((v) => !v);
          }}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            rightInspectorOpen ? 'text-[#DFC075] font-semibold' : 'text-[#D6E0DC]'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Ajustes</span>
        </button>
      </nav>

      {/* MODALS */}
      {showPreview && <PreviewModal doc={doc} onClose={() => setShowPreview(false)} />}
      {showExport && <ExportModal lang={lang} doc={doc} onClose={() => setShowExport(false)} />}
      {showProjects && (
        <ProjectsModal
          lang={lang}
          projects={savedProjects}
          currentProjectId={doc.id}
          onClose={() => setShowProjects(false)}
          onOpenProject={async (id) => {
            const loaded = await loadProjectFromDb(id);
            if (loaded) {
              loadNewDocument(loaded);
              setShowProjects(false);
            }
          }}
          onDuplicateProject={async (id) => {
            await duplicateProjectInDb(id);
            refreshProjects();
          }}
          onRenameProject={async (id, newName) => {
            await renameProjectInDb(id, newName);
            refreshProjects();
          }}
          onDeleteProject={async (id) => {
            await deleteProjectFromDb(id);
            refreshProjects();
          }}
          onExportCurrentJson={() => {
            const blob = new Blob([serializeProject(doc)], { type: 'application/json' });
            downloadBlob(blob, `${doc.name || 'proyecto'}.gabon.json`);
          }}
          onImportProjectJson={(text) => {
            try {
              const parsed = deserializeProject(text);
              loadNewDocument(parsed);
              setShowProjects(false);
            } catch {
              // Ignore invalid JSON file
            }
          }}
        />
      )}
    </div>
  );
}
