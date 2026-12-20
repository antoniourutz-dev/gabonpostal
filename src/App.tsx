import { PageStrip } from './components/PageStrip';
import { DesignBar, isLight } from './components/DesignTools';
import { editPages, applyTemplate, type PageAction } from './engine/pages';
import { studioCopy } from './i18n/studio';
import { Player } from './components/Player';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Type,
  Brush,
  Star,
  Download, Share2,
  Eye,
  FolderOpen,
  Smile,
  Moon,
  Sun,
  CheckCheck,
  LayoutGrid,
  Maximize2,
  PanelRight,
  Play,
  Redo2,
  Save,
  SlidersHorizontal,
  Undo2,
  UserRound,
} from 'lucide-react';
import {
  createDefaultAnimation,
  createEmptyDocument,
  type CanvasItem,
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
  blobToDataUrl,
  saveBinaryBlob,
  deleteProjectFromDb,
  duplicateProjectInDb,
  listStoredProjects,
  loadProjectFromDb,
  renameProjectInDb,
} from './storage/projectDb';
import { importProjectFile, exportProjectFile } from './storage/portableProject';
import { useLocalDraft } from './storage/useLocalDraft';
import { KidsTools } from './components/Personalize';
import { placePhoto } from './engine/layout';
import { downloadBlob } from './export/exportEngine';
import { audioEngine } from './audio/audioEngine';
import { WelcomeScreen } from './components/WelcomeScreen';
import type { BrushSettings } from './components/CanvasStage';
import { ExportModal, ProjectsModal } from './components/Modals';

const ShareCard = lazy(() => import('./components/ShareCard').then(module => ({ default: module.ShareCard })));
const CanvasStage = lazy(() => import('./components/CanvasStage').then(module => ({ default: module.CanvasStage })));
const LeftToolPanel = lazy(() => import('./components/LeftToolPanel').then(module => ({ default: module.LeftToolPanel })));
const RightInspector = lazy(() => import('./components/RightInspector').then(module => ({ default: module.RightInspector })));
const BottomTimelinePanel = lazy(() => import('./components/BottomTimelinePanel').then(module => ({ default: module.BottomTimelinePanel })));

export default function App() {
  const autostart =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1';

  const [view, setView] = useState<'welcome' | 'editor'>(autostart ? 'editor' : 'welcome');
  const [kids, setKids] = useState(false);
  const [lang, setLang] = useState<Language>(() => {
    try { const l = localStorage.getItem('gabon_language'); if (l === 'en' || l === 'eu') return l; } catch {}
    return 'es';
  });
  const [theme, setTheme] = useState<StudioTheme>(() => {
    try { if (localStorage.getItem('gabon_theme') === 'elegant') return 'elegant'; } catch {}
    return 'magic';
  });
  const [history, setHistory] = useState<HistoryState>(() =>
    createHistory(TEMPLATES_CATALOG[0].build(lang))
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
  const modeLabel = kids
    ? { es: 'Editor completo', eu: 'Editore osoa', en: 'Full editor' }[lang]
    : { es: 'Modo peques', eu: 'Haurrentzat', en: 'Kids mode' }[lang];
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
  const [showShare, setShowShare] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showProjects, setShowProjects] = useState(false);

  const t = TRANSLATIONS[lang];
  const l = studioCopy[lang];
  const clipboard = useRef<CanvasItem[]>([]);
  const [pageVersion, setPageVersion] = useState(0);
  const [photoError, setPhotoError] = useState(false);
  const [draggingPhoto, setDraggingPhoto] = useState(false);
  const activePage = useRef('');
  activePage.current = [view, doc.id, doc.pageIndex ?? 0, pageVersion].join(':');

  // Apply Elegant vs Magic visual theme class on root html element
  useEffect(() => {
    document.documentElement.classList.toggle('theme-elegant', theme === 'elegant');
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('gabon_language', lang);
      localStorage.setItem('gabon_theme', theme);
    } catch { /* Continue without persisting UI preferences. */ }
  }, [theme, lang]);

  // Load saved projects metadata from IndexedDB on startup
  const refreshProjects = useCallback(async () => {
    const list = await listStoredProjects();
    setSavedProjects(list);
  }, []);

  useEffect(() => {
    refreshProjects();
  }, [refreshProjects]);

  const { status, save } = useLocalDraft(doc, view === 'editor' && !showProjects, refreshProjects);

  useEffect(() => {
    const mobile = matchMedia('(max-width: 1023px)');
    function adjust() {
      if (mobile.matches) {
        setLeftDrawerOpen(false);
        setRightInspectorOpen(false);
      }
    }
    mobile.addEventListener('change', adjust);
    return () => mobile.removeEventListener('change', adjust);
  }, []);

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
    setPhotoError(false);
    setDraggingPhoto(false);
    clipboard.current = [];
    setShowGrid(false);
    setBottomPanelOpen(false);
    setRightInspectorOpen(window.innerWidth >= 1200);
    setElemCategoryPreset('all');
    setShakeBoost(0);
    setSelectedIds([]);
    setTimeSec(0);
    setIsPlaying(false);
    if (initialTab) {
      setActiveTab(initialTab);
      if (typeof window === 'undefined' || window.innerWidth >= 1024) {
        setLeftDrawerOpen(true);
      } else {
        setLeftDrawerOpen(initialTab === 'photos');
      }
    }
    setActiveMode(initialMode || 'select');
    window.scrollTo(0, 0);
    setView('editor');
  }, []);

  function resetPage() {
    setTimeSec(0);
    setShakeBoost(0);
    setActiveMode('select');
    setIsPlaying(false);
    setSelectedIds([]);
    setPageVersion(v => v + 1);
    if (window.innerWidth < 1024) {
      setLeftDrawerOpen(false);
      setRightInspectorOpen(false);
    }
  }

  function changePage(action: PageAction) {
    if (action === (doc.pageIndex ?? 0)) return;
    updateDoc(prev => editPages(prev, action), typeof action !== 'number');
    resetPage();
  }

  const goHome = async () => {
    setIsPlaying(false);
    if (await save()) {
      setKids(false);
      setView('welcome');
    }
  };

  const handleManualSave = useCallback(async () => {
    if (await save()) audioEngine.playUiSfx('chime', doc.audio.sfxEnabled);
  }, [save, doc.audio.sfxEnabled]);

  const handleUndo = useCallback(() => {
    setIsPlaying(false);
    setTimeSec(0);
    setHistory((h) => undoHistory(h));
    setSelectedIds([]);
  }, []);

  const handleRedo = useCallback(() => {
    setIsPlaying(false);
    setTimeSec(0);
    setHistory((h) => redoHistory(h));
    setSelectedIds([]);
  }, []);

  const handleDuplicate = useCallback(() => {
    if (selectedIds.length === 0) return;
    const result = duplicateSelectedItems(doc.items, selectedIds);
    updateDoc(prev => ({ ...prev, items: result.items }));
    setSelectedIds(result.newIds);
  }, [doc.items, selectedIds, updateDoc]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const set = new Set(selectedIds);
    updateDoc((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.locked || !set.has(i.id)),
    }));
    setSelectedIds([]);
  }, [selectedIds, updateDoc]);

  const workspace = useRef<HTMLDivElement>(null);
  const handleFitZoom = useCallback(() => {
    const area = workspace.current;
    if (!area) return;
    const compact = area.clientWidth < 550;
    const availableWidth = area.clientWidth - (compact ? 24 : 72);
    const availableHeight = area.clientHeight - (kids || window.innerWidth < 768 ? 78 : 134);
    const fit = Math.min(availableWidth / doc.width, availableHeight / doc.height, 1.15);
    setZoom(Math.max(0.08, Math.floor(fit * 100) / 100));
  }, [kids, doc.width, doc.height]);

  // Global keyboard shortcuts inside Editor (including arrow nudging & 0 fit zoom)
  useEffect(() => {
    if (view !== 'editor' || showPreview || showExport || showProjects || showShare) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]') || e.isComposing) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && (key === 'c' || key === 'x') && selectedIds.length) {
        e.preventDefault();
        clipboard.current = doc.items.filter(item => selectedIds.includes(item.id) && (key !== 'x' || !item.locked));
        if (key === 'x') handleDeleteSelected();
      } else if (mod && key === 'v' && clipboard.current.length) {
        e.preventDefault();
        const source = clipboard.current;
        const clones = duplicateSelectedItems(source, source.map(item => item.id));
        const items = clones.items.slice(source.length).map((item, i) => ({
          ...item, name: source[i].name,
          x: doc.items.includes(source[i]) ? item.x : source[i].x, y: doc.items.includes(source[i]) ? item.y : source[i].y,
        }));
        clipboard.current = items;
        updateDoc(prev => ({ ...prev, items: [...prev.items, ...items] }));
        setSelectedIds(clones.newIds);
        setActiveMode('select');
      } else if (mod && key === 'a') {
        e.preventDefault();
        setActiveMode('select');
        setSelectedIds(doc.items.filter(item => item.visible && !item.locked).map(item => item.id));
      } else if (mod && key === 'g' && selectedIds.length) {
        e.preventDefault();
        const fn = e.shiftKey ? ungroupSelectedItems : groupSelectedItems;
        updateDoc(prev => ({ ...prev, items: fn(prev.items, selectedIds) }));
      } else if (key === 'escape') {
        setActiveMode('select');
        setSelectedIds([]);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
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
    view, showPreview, showExport, showProjects, showShare, doc.items,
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
    if (!kids && window.innerWidth >= 1024) {
      setRightInspectorOpen(true);
    } else if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setLeftDrawerOpen(false);
    }
    audioEngine.playUiSfx('click', doc.audio.sfxEnabled);
  };

  const handleAddText = (preset?: Partial<TextItem>) => {
    const greeting = { es: '¡Feliz Navidad!', eu: 'Gabon zoriontsuak!', en: 'Merry Christmas!' }[lang];
    const w = preset?.width || Math.min(620, doc.width * 0.9);
    const h = preset?.height || 100;
    const item: TextItem = {
      id: `txt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: (preset?.text || greeting).slice(0, 22),
      type: 'text',
      text: greeting,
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
      fill: isLight(doc.background.color) ? '#0E392F' : '#FAF7F0',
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
    if (window.innerWidth < 1024) setLeftDrawerOpen(false);
    setRightInspectorOpen(!kids && window.innerWidth >= 1024);
    audioEngine.playUiSfx('click', doc.audio.sfxEnabled);
  };

  const importPhoto = async (file: File, mask: PhotoMaskType = 'none', replaceId?: string) => {
    const target = activePage.current;
    setPhotoError(false);
    try {
      const dataUrl = await blobToDataUrl(file);
      const img = new Image();
      img.src = dataUrl;
      await img.decode();
      if (target !== activePage.current) return;
      const assetKey = await saveBinaryBlob(file, file.name);
      if (target !== activePage.current) return;
      const name = file.name.replace(/\.[^.]+$/, '') || t.tabPhotos;
      if (replaceId) {
        updateDoc(prev => ({ ...prev, items: prev.items.map(item =>
          item.type === 'photo' && item.id === replaceId && !item.locked
            ? { ...item, assetKey, dataUrl, name, cropZoom: 1, cropX: 0, cropY: 0 } : item) }));
        if (window.innerWidth < 1024) setLeftDrawerOpen(false);
      } else handleAddPhoto(assetKey, dataUrl, mask, name);
    } catch {
      if (target === activePage.current) setPhotoError(true);
    }
  };

  useEffect(() => {
    if (view !== 'editor') return;
    function pasteImage(event: ClipboardEvent) {
      if (document.querySelector('dialog[open]') || document.activeElement?.matches('input, textarea, [contenteditable]')) return;
      const photo = event.clipboardData?.files[0];
      if (!photo?.type.startsWith('image/')) return;
      event.preventDefault();
      void importPhoto(photo);
    }
    window.addEventListener('paste', pasteImage);
    return () => window.removeEventListener('paste', pasteImage);
  }, [view, doc, selectedIds, kids, lang]);

  const handleAddPhoto = (assetKey: string, dataUrl: string, mask: PhotoMaskType, name: string) => {
    const elf = doc.items.find(item => item.type === 'svg' && item.assetId === 'char_face_elf_frame' && !item.facePhotoKey);
    if (elf && !doc.items.some(item => item.type === 'shape' && item.photoSlot)) {
      updateDoc(prev => ({ ...prev, items: prev.items.map(it => it.id === elf.id ? { ...it, facePhotoKey: dataUrl } : it) }));
      setSelectedIds([elf.id]);
      if (window.innerWidth < 1024) setLeftDrawerOpen(false);
      return;
    }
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
    updateDoc((prev) => ({ ...prev, items: placePhoto(prev.items, photo, selectedIds) }));
    setSelectedIds([photo.id]);
    setActiveMode('select');
    if (window.innerWidth < 1024) setLeftDrawerOpen(false);
    setRightInspectorOpen(!kids && window.innerWidth >= 1024);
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
        photoSlot: 'none',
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

  const handleLaunchWorkshop = async (w: 'tree' | 'snowman' | 'snowglobe' | 'surprise' | 'crafts') => {
    const builders = {
      tree: createTreeWorkshopDoc,
      snowman: createSnowmanWorkshopDoc,
      snowglobe: createSnowglobeWorkshopDoc,
      surprise: createSurpriseGiftWorkshopDoc,
      crafts: createCraftsWorkshopDoc,
    };
    if (view === 'editor' && !(await save())) return;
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

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const openProject = async (id: string) => {
    const loaded = await loadProjectFromDb(id);
    if (loaded) {
      loadNewDocument(loaded, 'templates');
      setShowProjects(false);
    } else {
      await refreshProjects();
      setShowProjects(true);
    }
  };

  const projectManager = showProjects && (
    <ProjectsModal
      lang={lang}
      projects={savedProjects}
      currentProjectId={view === 'editor' ? doc.id : ''}
      onClose={() => setShowProjects(false)}
      onOpenProject={openProject}
      onDuplicateProject={async id => {
        await duplicateProjectInDb(id);
        await refreshProjects();
      }}
      onRenameProject={async (id, name) => {
        await renameProjectInDb(id, name);
        if (doc.id === id && name.trim()) updateDoc(prev => ({ ...prev, name: name.trim() }), false);
        await refreshProjects();
      }}
      onDeleteProject={async id => {
        await deleteProjectFromDb(id);
        if (doc.id === id) setView('welcome');
        await refreshProjects();
      }}
      onExportProject={async id => {
        const saved = await loadProjectFromDb(id);
        if (saved) downloadBlob(await exportProjectFile(saved), `${saved.name || 'postal'}.gabon.json`);
      }}
      onImportProjectJson={async text => {
        const parsed = await importProjectFile(text);
        loadNewDocument(parsed);
        setShowProjects(false);
      }}
    />
  );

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
          onOpenProject={openProject}
          onCreateBlank={(width, height, color) => {
            const blank = createEmptyDocument({ name: { es: 'Mi postal', en: 'My card', eu: 'Nire postala' }[lang] });
            loadNewDocument({ ...blank, width, height, background: { ...blank.background, kind: 'solid', color, texture: 'none' }, effects: { ...blank.effects, snow: 0, bokehLights: 0, goldParticles: 0 } }, 'backgrounds');
          }}
          onStartFreeDraw={() =>
            loadNewDocument(
              createEmptyDocument({
                name: t.actionFreeDraw,
                effects: { ...createEmptyDocument().effects, snow: 0, bokehLights: 0, goldParticles: 0 },
                background: { kind: 'paper', color: '#FAF6EE', color2: '#EFE8D8', angle: 135, texture: 'paper', textureOpacity: 0.45 },
              }),
              'draw',
              'draw'
            )
          }
          onStartWorkshop={handleLaunchWorkshop}
          onStartPhotoCard={() => {
            const photoTpl = TEMPLATES_CATALOG.find((tpl) => tpl.id === 'illustration_cookies') || TEMPLATES_CATALOG[0];
            loadNewDocument(photoTpl.build(lang), 'photos');
          }}
          onOpenProjects={() => setShowProjects(true)}
          onSelectTemplate={(tpl, easy, design) => { setKids(!!easy); loadNewDocument(design ?? tpl.build(lang), tpl.category === 'fotografica' ? 'photos' : 'templates'); }}
        />
        {projectManager}
      </>
    );
  }

  // ================= MAIN CREATIVE STUDIO EDITOR =================
  return (
    <div
      className="studio h-dvh w-full overflow-hidden flex flex-col" data-kids={kids}
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
      data-testid="studio-editor"
      onDragOver={e => {
        if (!e.dataTransfer.types.includes('Files') || document.querySelector('dialog[open]')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        setDraggingPhoto(true);
      }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDraggingPhoto(false); }}
      onDrop={e => {
        if (!e.dataTransfer.types.includes('Files') || document.querySelector('dialog[open]')) return;
        e.preventDefault();
        setDraggingPhoto(false);
        const photo = e.dataTransfer.files[0];
        if (photo) void importPhoto(photo);
      }}
    >
      <header className="studio-bar">
        <button onClick={goHome} aria-label={t.home} title={t.home} className="studio-home">
          <img src="/mark.svg" alt="" /><span>Gabon Studio</span>
        </button>
        <input aria-label={t.rename} value={doc.name} onChange={e => {
          const name = e.currentTarget.value;
          updateDoc(prev => ({ ...prev, name }), false);
        }} />
        {!kids && <button className="bar-extra" onClick={async () => {
          setIsPlaying(false);
          if (await save()) setShowProjects(true);
        }} title={t.projectsTitle} aria-label={t.projectsTitle}><FolderOpen /></button>}
        <span className="bar-divider" />
        <button onClick={handleUndo} disabled={!history.past.length} aria-label={t.undo} title={t.undo + ' (Ctrl+Z)'}><Undo2 /></button>
        <button onClick={handleRedo} disabled={!history.future.length} aria-label={t.redo} title={t.redo + ' (Ctrl+Y)'}><Redo2 /></button>
        <button onClick={handleManualSave} aria-label={t.save} title={(status === 'saved' ? l.saved : t.save) + ' (Ctrl+S)'} className="bar-save">
          {status === 'saved' ? <CheckCheck /> : <Save />}
          <span>{status === 'saved' ? t.saved : status === 'pending' ? l.saving : t.save}</span>
        </button>
        <div className="bar-spacer" />
        <button className="bar-mode" aria-pressed={kids} title={modeLabel} aria-label={modeLabel} onClick={() => {
          setKids(!kids);
          setActiveMode('select');
          setSelectedIds([]);
          setIsPlaying(false);
        }}>{kids ? <SlidersHorizontal /> : <Smile />}<span>{modeLabel}</span></button>
        {!kids && <>
          <button className="bar-extra" onClick={handleFullscreen} aria-label={t.fullscreen} title={t.fullscreen}><Maximize2 /></button>
          <button className="bar-extra" aria-label={t.nightView} title={t.nightView}
            onClick={() => setTheme(theme === 'magic' ? 'elegant' : 'magic')}>{theme === 'magic' ? <Moon /> : <Sun />}</button>
          <select aria-label="Idioma / Hizkuntza / Language" value={lang} onChange={e => setLang(e.target.value as Language)}>
            <option value="eu">EU</option><option value="es">ES</option><option value="en">EN</option>
          </select>
          <button aria-pressed={rightInspectorOpen} aria-label={t.inspectorTitle} title={t.inspectorTitle} className="bar-inspector"
            onClick={() => { setRightInspectorOpen(!rightInspectorOpen); if (window.innerWidth < 1024) setLeftDrawerOpen(false); }}>
            <PanelRight />
          </button>
        </>}
        <button aria-label={t.preview} title={t.preview} className="bar-preview"
          onClick={() => { setIsPlaying(false); setShowPreview(true); }}><Eye /><span>{t.preview}</span></button>
        {!kids && <button className="share-action" title={t.exportShare} aria-label={t.exportShare}
          onClick={() => { setIsPlaying(false); setShowShare(true); }}><Share2 /><span>{t.exportShare}</span></button>}
        <button className="bar-export" aria-label={t.export} title={t.export} onClick={() => { setIsPlaying(false); setShowExport(true); }}>
          <Download /><span>{t.export}</span>
        </button>
      </header>
      {photoError && <div role="alert" className="draft-error">
        {l.photoError}<button onClick={() => setPhotoError(false)}>{l.close}</button>
      </div>}
      {status === 'error' && <div role="alert" className="draft-error">
        {{ es: 'No se pudo guardar en este dispositivo. Descarga una copia antes de salir.',
          eu: 'Ezin izan da gorde. Deskargatu kopia bat irten aurretik.',
          en: 'Local save failed. Download a copy before leaving.' }[lang]}
        <button onClick={() => downloadBlob(new Blob([serializeProject(doc)], { type: 'application/json' }), doc.name + '.gabon.json')}>
          {t.exportProjectJson}
        </button>
        <button onClick={() => setView('welcome')}>{t.home}</button>
      </div>}

      <Suspense fallback={<div className="m-auto" role="status">Gabon Studio…</div>}>
      {/* MIDDLE WORKSPACE: Left Rail+Drawer | Central Canvas | Right Inspector */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {!kids && <LeftToolPanel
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
          onToggleDrawer={() => setLeftDrawerOpen(v => !v)}
          activeMode={activeMode}
          onChangeMode={setActiveMode}
          brush={brush}
          onChangeBrush={(patch) => setBrush((b) => ({ ...b, ...patch }))}
          selectedIds={selectedIds}
          onApplyTemplate={async (tpl: TemplateDefinition, action) => {
            const design = tpl.build(lang);
            if (action === 'file') {
              if (await save()) loadNewDocument(design, tpl.category === 'fotografica' ? 'photos' : 'templates');
              return;
            }
            updateDoc(prev => applyTemplate(prev, design, action === 'replace'));
            resetPage();
            if (tpl.category === 'fotografica') {
              setActiveTab('photos');
              setLeftDrawerOpen(true);
            }
          }}
          onUpdateDocument={(u) => updateDoc(u, true)}
          onAddSvgAsset={handleAddSvgAsset}
          onAddText={handleAddText}
          onAddPhoto={importPhoto}
          onAddCollage={handleAddCollage}
          onLaunchWorkshop={handleLaunchWorkshop}
          onQuickMagic={handleQuickMagic}
          onApplyChoreography={handleApplyChoreography}
          elemCategoryPreset={elemCategoryPreset}
          favorites={favorites}
          onToggleFavorite={handleToggleFavorite}
        />}

        <div className="studio-center">
        {draggingPhoto && <div className="photo-target"><ImageIcon />{t.uploadPhoto}</div>}
        {!kids && <DesignBar lang={lang} doc={doc} update={updateDoc} mode={activeMode} onMode={setActiveMode}
          selectedIds={selectedIds} onText={() => handleAddText()} onInspect={() => {
            setRightInspectorOpen(true);
            if (window.innerWidth < 1024) setLeftDrawerOpen(false);
          }} />}
        <CanvasStage
          workspaceRef={workspace} lang={lang}
          kids={kids}
          key={[doc.id, doc.pageIndex ?? 0, pageVersion].join(':')}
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
                if (!set.has(it.id) || it.locked) return it;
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
            } else if (action === 'photos') {
              setActiveTab('photos');
              setActiveMode('select');
              setLeftDrawerOpen(true);
              if (window.innerWidth < 1024) setRightInspectorOpen(false);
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

        {(!kids || !!doc.otherPages?.length) && <PageStrip simple={kids} doc={doc} lang={lang} onChange={changePage} />}
        </div>

        {!kids && <RightInspector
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
        />}
      </div>

      {kids ? <KidsTools
        lang={lang} doc={doc} brush={brush} selectedId={selectedIds[0]}
        onMode={mode => { setActiveMode(mode); setSelectedIds([]); }}
        onBrush={patch => setBrush(prev => ({ ...prev, ...patch }))}
        onSticker={handleAddSvgAsset} onText={handleAddText} onUpdateDocument={updateDoc}
      /> : <>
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
          updateDoc((prev) => ({ ...prev, items: prev.items.filter((it) => it.locked || it.id !== id) }));
          setSelectedIds((prev) => prev.filter((x) => x !== id));
        }}
      />

      <nav className="mobile-tools" aria-label="Gabon Studio" data-testid="mobile-studio-bar">
        <button aria-pressed={rightInspectorOpen} onClick={() => {
          setLeftDrawerOpen(false);
          setRightInspectorOpen(v => !v);
        }}><SlidersHorizontal />{{ es: 'Ajustes', eu: 'Ezarpenak', en: 'Settings' }[lang]}</button>
        {([
          ['templates', LayoutGrid, t.tabTemplates], ['text', Type, t.tabText], ['photos', ImageIcon, t.tabPhotos],
          ['elements', Star, t.tabElements], ['draw', Brush, t.tabDraw], ['characters', UserRound, t.tabCharacters],
          ['animate', Play, t.tabAnimate],
        ] as const).map(([tab, Icon, label]) => <button key={tab} aria-pressed={leftDrawerOpen && activeTab === tab}
          onClick={() => {
            setRightInspectorOpen(false);
            setActiveMode(tab === 'draw' ? 'draw' : 'select');
            setLeftDrawerOpen(!leftDrawerOpen || activeTab !== tab);
            setActiveTab(tab);
          }}><Icon />{label}</button>)}
      </nav>
      </>}

      </Suspense>

      {/* MODALS */}
      {showPreview && <Player lang={lang} doc={doc} onClose={() => setShowPreview(false)} />}
      {showShare && <Suspense fallback={<div role="status">{l.loading}</div>}>
        <ShareCard lang={lang} doc={doc} onClose={() => setShowShare(false)} onDownload={() => {
          setShowShare(false); setShowExport(true);
        }} />
      </Suspense>}
      {showExport && <ExportModal lang={lang} doc={doc} onClose={() => setShowExport(false)} />}
      {projectManager}
    </div>
  );
}
