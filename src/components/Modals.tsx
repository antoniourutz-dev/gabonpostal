import { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FileDown,
  FileUp,
  FolderOpen,
  Play,
  RotateCcw,
  Share2,
  Snowflake,
  Trash2,
  X,
  Check,
  Edit3,
} from 'lucide-react';
import type { Language, ProjectDocument, StoredProjectMeta } from '../types/document';
import { TRANSLATIONS } from '../i18n/translations';
import { renderDocumentToCanvas, sharedImageCache } from '../engine/renderer';
import { audioEngine } from '../audio/audioEngine';
import {
  detectExportCapabilities,
  downloadBlob,
  exportAnimatedGif,
  exportPrintablePdf,
  exportStaticImage,
  exportVideoClip,
  shareBlobIfSupported,
  type ExportFormat,
} from '../export/exportEngine';

// ==================================================
// 1. LIVE PREVIEW MODAL (USES SAME RENDER ENGINE AS EXPORT)
// ==================================================

interface PreviewModalProps {
  doc: ProjectDocument;
  onClose: () => void;
}

export function PreviewModal({ doc, onClose }: PreviewModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shakeBoost, setShakeBoost] = useState(0);
  const [timeSec, setTimeSec] = useState(0);
  const startRef = useRef<number>(performance.now());
  const shakeRef = useRef(0);
  shakeRef.current = shakeBoost;

  useEffect(() => {
    let rafId = 0;
    let alive = true;
    startRef.current = performance.now();

    sharedImageCache.preloadDocument(doc).then(() => {
      if (!alive) return;
      audioEngine.startMixPlayback(doc.audio, doc.duration);

      const tick = (now: number) => {
        if (!alive) return;
        const t = ((now - startRef.current) / 1000) % doc.duration;
        setTimeSec(t);
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            renderDocumentToCanvas(ctx, doc, t, {
              isPlaying: true,
              shakeBoost: shakeRef.current,
            });
            ctx.restore();
          }
        }
        if (shakeRef.current > 0.01) {
          setShakeBoost((s) => Math.max(0, s * 0.985));
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    });

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      audioEngine.stopAll();
    };
  }, [doc]);

  const handleReplay = () => {
    startRef.current = performance.now();
    audioEngine.startMixPlayback(doc.audio, doc.duration);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vista previa animada"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div
        className="w-full max-w-4xl rounded-2xl overflow-hidden border shadow-2xl flex flex-col"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
      >
        <div
          className="px-3 py-3 flex flex-wrap items-center justify-between border-b gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-3">
            <span className="font-display font-semibold text-sm">{doc.name}</span>
            <span className="font-mono-tabular text-xs opacity-70">
              {timeSec.toFixed(1)}s / {doc.duration}s
            </span>
          </div>
          <div className="flex items-center gap-2">
            {doc.snowglobe?.enabled && (
              <button
                type="button"
                onClick={() => setShakeBoost(1.2)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <Snowflake className="w-3.5 h-3.5" />
                Agitar bola
              </button>
            )}
            <button
              type="button"
              onClick={handleReplay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-black/10 hover:bg-black/15"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Repetir
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista previa"
              className="p-1.5 rounded-lg hover:bg-black/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 flex items-center justify-center bg-[#0B0E13]">
          <canvas
            ref={canvasRef}
            width={doc.width}
            height={doc.height}
            className="max-w-full max-h-[70vh] rounded-lg shadow-2xl object-contain"
          />
        </div>
      </div>
    </div>
  );
}

// ==================================================
// 2. REAL EXPORT MODAL (PNG, JPEG, GIF, WebM/MP4, PDF)
// ==================================================

interface ExportModalProps {
  lang: Language;
  doc: ProjectDocument;
  onClose: () => void;
}

export function ExportModal({ lang, doc, onClose }: ExportModalProps) {
  const t = TRANSLATIONS[lang];
  const caps = detectExportCapabilities();

  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState<number>(2);
  const [quality, setQuality] = useState<number>(0.92);
  const [transparentBg, setTransparentBg] = useState(false);
  const [duration, setDuration] = useState<3 | 5 | 10 | 15 | 30>(doc.duration);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{ blob: Blob; filename: string; sizeKb: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fields = doc.items.filter(item => item.type === 'text' && item.visible && !item.locked);
  const [field, setField] = useState('');
  const [lines, setLines] = useState('');
  const messages = lines.split('\n').map(s => s.trim()).filter(Boolean);
  const invalidSeries = format === 'pdf' && !!field && (!messages.length || messages.length > 30);
  const printLabels = {
    es: ['Personalizar en serie', 'Una sola postal', 'Sustituye el texto elegido con una dedicatoria por línea. Cada una se imprimirá en una página A5.', 'páginas'],
    eu: ['Sorta pertsonalizatu', 'Postal bakarra', 'Idatzi mezu bat lerro bakoitzean aukeratutako testuaren ordez. Mezu bakoitza A5 orri batean inprimatuko da.', 'orrialde'],
    en: ['Personalize a set', 'Single card', 'Replace the selected text with one message per line. Each card prints on a separate A5 page.', 'pages'],
  }[lang];
  useEffect(() => () => abortRef.current?.abort(), []);

  const safeBaseName = (doc.name || 'gabon-studio-postal')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-|-$/g, '') || 'gabon-studio-postal';

  const handleStartExport = async () => {
    setErrorMsg(null);
    setLastResult(null);
    setExporting(true);
    setProgress(5);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let blob: Blob;
      const ext: string = format;

      if (format === 'png' || format === 'jpeg') {
        blob = await exportStaticImage(doc, {
          format,
          scale,
          quality,
          transparentBg,
          timeSec: 0,
        });
        setProgress(100);
      } else if (format === 'pdf') {
        blob = await exportPrintablePdf(doc, 0, field ? {
          field, messages, signal: controller.signal, progress: setProgress,
        } : undefined);
        setProgress(100);
      } else if (format === 'gif') {
        blob = await exportAnimatedGif(doc, {
          duration,
          fps: 12,
          maxWidth: scale >= 2 ? 720 : 540,
          onProgress: setProgress,
          signal: controller.signal,
        });
      } else {
        blob = await exportVideoClip(doc, {
          format,
          duration,
          fps: 24,
          scale: Math.min(1.5, scale === 1 ? 0.75 : 1),
          includeAudio,
          onProgress: setProgress,
          signal: controller.signal,
        });
      }

      controller.signal.throwIfAborted();
      const filename = `${safeBaseName}.${ext}`;
      downloadBlob(blob, filename);
      setLastResult({ blob, filename, sizeKb: Math.max(1, Math.round(blob.size / 1024)) });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setErrorMsg(err instanceof Error ? err.message : 'Error al exportar.');
      }
    } finally {
      setExporting(false);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleShare = async () => {
    if (!lastResult) return;
    await shareBlobIfSupported(lastResult.blob, lastResult.filename, doc.name);
  };

  const formatCards: Array<{ id: ExportFormat; label: string; desc: string; disabled?: boolean }> = [
    { id: 'png', label: 'PNG', desc: 'Alta nitidez · Transparencia opcional' },
    { id: 'jpeg', label: 'JPEG', desc: 'Ligero para enviar por mensajería' },
    { id: 'gif', label: 'GIF Animado', desc: 'Animación sin sonido' },
    { id: 'webm', label: 'Vídeo WebM', desc: caps.canWebm ? 'Animación + audio real' : 'No soportado', disabled: !caps.canWebm },
    { id: 'mp4', label: 'Vídeo MP4', desc: caps.canMp4 ? 'Codificador nativo disponible' : 'Requiere códec MP4 nativo', disabled: !caps.canMp4 },
    { id: 'pdf', label: 'PDF Impresión', desc: 'Listo para imprimir en A5' },
  ];

  const isAnimated = format === 'gif' || format === 'webm' || format === 'mp4';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.exportTitle}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div
        className="w-full max-w-xl max-h-[92dvh] rounded-2xl border shadow-2xl overflow-y-auto"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
      >
        <div
          className="px-5 py-4 flex items-center justify-between border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 className="font-display text-lg font-semibold">{t.exportTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de exportación"
            className="p-1.5 rounded-lg hover:bg-black/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Format Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {formatCards.map((fc) => (
              <button
                key={fc.id}
                type="button"
                disabled={fc.disabled || exporting}
                aria-pressed={format === fc.id}
                onClick={() => {
                  setFormat(fc.id);
                  setLastResult(null);
                  setErrorMsg(null);
                  if (['gif', 'webm', 'mp4'].includes(fc.id)) setScale(Math.min(scale, 2));
                }}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  format === fc.id
                    ? 'border-[#C9A24D] bg-[#C9A24D]/15'
                    : 'border-transparent bg-black/5 hover:bg-black/10'
                } ${fc.disabled ? 'opacity-45 cursor-not-allowed' : ''}`}
              >
                <div className="text-xs font-bold">{fc.label}</div>
                <div className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                  {fc.desc}
                </div>
              </button>
            ))}
          </div>

          {format === 'pdf' && fields.length > 0 && (
            <div className="space-y-3 text-sm">
              <label className="block font-semibold">{printLabels[0]}
                <select value={field} disabled={exporting} onChange={event => {
                  setField(event.target.value);
                  setLastResult(null);
                }} className="block mt-2 w-full border rounded-lg p-2 font-normal bg-transparent">
                  <option value="">{printLabels[1]}</option>
                  {fields.map((item, index) => <option key={item.id} value={item.id}>
                    {index + 1} · {item.type === 'text' ? item.text : item.name}
                  </option>)}
                </select>
              </label>
              {field && <label className="block">{printLabels[2]}
                <textarea rows={4} disabled={exporting} value={lines} placeholder={'Ane\nMikel\nAmaya'}
                  onChange={event => { setLines(event.target.value); setLastResult(null); }}
                  className="block mt-2 mb-1 w-full border rounded-lg p-2 bg-transparent" />
                <span aria-live="polite" className={invalidSeries ? 'text-red-600' : ''}>
                  {messages.length} / 30 {printLabels[3]}
                </span>
              </label>}
            </div>
          )}

          {format !== 'pdf' && <div className="grid grid-cols-2 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="font-semibold block">Resolución</span>
              <select
                value={scale}
                disabled={exporting}
                onChange={(e) => setScale(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-lg border bg-transparent"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <option value={1}>{format === 'gif' ? '540 px' : isAnimated ? '75%' : `1× (${doc.width}×${doc.height})`}</option>
                <option value={2}>{format === 'gif' ? '720 px' : isAnimated ? '100%' : `2× (${doc.width * 2}×${doc.height * 2})`}</option>
                {!isAnimated && <option value={3}>Ultra impresión 3x</option>}
              </select>
            </label>

            {isAnimated ? (
              <label className="space-y-1.5">
                <span className="font-semibold block">Duración de clip</span>
                <select
                  value={duration}
                  disabled={exporting}
                  onChange={(e) => setDuration(Number(e.target.value) as 3 | 5 | 10 | 15 | 30)}
                  className="w-full px-2.5 py-2 rounded-lg border bg-transparent font-mono-tabular"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  <option value={3}>3 segundos</option>
                  <option value={5}>5 segundos</option>
                  <option value={10}>10 segundos</option>
                  <option value={15}>15 segundos</option>
                  <option value={30}>30 segundos</option>
                </select>
              </label>
            ) : format === 'jpeg' && (
              <label className="space-y-1.5">
                <span className="font-semibold block">Calidad ({Math.round(quality * 100)}%)</span>
                <input
                  type="range"
                  min={60}
                  max={100}
                  value={Math.round(quality * 100)}
                  onChange={(e) => setQuality(Number(e.target.value) / 100)}
                  className="w-full studio-range mt-2"
                />
              </label>
            )}
          </div>}

          {format === 'png' && (
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="font-medium">Fondo transparente (PNG sin fondo)</span>
              <input
                type="checkbox"
                checked={transparentBg}
                onChange={(e) => setTransparentBg(e.target.checked)}
                className="accent-[#C9A24D] w-4 h-4"
              />
            </label>
          )}

          {(format === 'webm' || format === 'mp4') && (
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="font-medium">Incluir música y grabación de voz en el vídeo</span>
              <input
                type="checkbox"
                checked={includeAudio}
                onChange={(e) => setIncludeAudio(e.target.checked)}
                className="accent-[#C9A24D] w-4 h-4"
              />
            </label>
          )}

          {/* Real Progress Bar */}
          {exporting && (
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-medium">
                <span>{t.exportRendering}</span>
                <span className="font-mono-tabular">{progress}%</span>
              </div>
              <div className="h-2 rounded-full bg-black/15 overflow-hidden">
                <div
                  className="h-full transition-all duration-150"
                  style={{ width: `${progress}%`, backgroundColor: '#C9A24D' }}
                />
              </div>
            </div>
          )}

          {errorMsg && <div className="text-xs text-red-600 font-medium">{errorMsg}</div>}

          {lastResult && !exporting && (
            <div
              className="p-3 rounded-xl border flex items-center justify-between gap-3 text-xs"
              style={{ backgroundColor: 'var(--accent-gold-soft)', borderColor: '#C9A24D' }}
              data-testid="export-success-banner"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Check className="w-4 h-4 shrink-0 text-emerald-700" />
                <span className="truncate font-medium">
                  Exportado: {lastResult.filename} ({lastResult.sizeKb} KB)
                </span>
              </div>
              {caps.canShareFiles && (
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E2F24] text-white font-semibold shrink-0"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {t.exportShare}
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            {exporting ? (
              <button
                type="button"
                onClick={handleCancel}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-600 text-white"
              >
                {t.exportCancel}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-black/5 hover:bg-black/10"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  disabled={invalidSeries}
                  onClick={handleStartExport}
                  className="disabled:opacity-50 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white shadow-md"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  <Download className="w-4 h-4" />
                  {t.exportDownload}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ==================================================
// 3. MY PROJECTS MODAL (IndexedDB + JSON Import/Export)
// ==================================================

interface ProjectsModalProps {
  lang: Language;
  projects: StoredProjectMeta[];
  currentProjectId: string;
  onClose: () => void;
  onOpenProject: (id: string) => void;
  onDuplicateProject: (id: string) => void;
  onRenameProject: (id: string, name: string) => void;
  onDeleteProject: (id: string) => void;
  onExportProject: (id: string) => Promise<void>;
  onImportProjectJson: (jsonText: string) => Promise<void>;
}

export function ProjectsModal({
  lang,
  projects,
  currentProjectId,
  onClose,
  onOpenProject,
  onDuplicateProject,
  onRenameProject,
  onDeleteProject,
  onExportProject,
  onImportProjectJson,
}: ProjectsModalProps) {
  const t = TRANSLATIONS[lang];
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');

  const [fileError, setFileError] = useState(false);
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setFileError(false);
      await onImportProjectJson(await file.text());
    } catch { setFileError(true); }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.projectsTitle}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
      >
        <div
          className="px-4 py-4 flex flex-wrap items-center justify-between gap-2 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <FolderOpen className="w-5 h-5 text-[#C9A24D]" />
            <h2 className="font-display text-lg font-semibold">{t.projectsTitle}</h2>
          </div>

          <div className="flex items-center gap-2">
            <input ref={fileRef} type="file" accept=".json" onChange={handleImportFile} className="hidden" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-black/5 hover:bg-black/10"
            >
              <FileUp className="w-3.5 h-3.5" />
              {t.importProject}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar proyectos"
              className="p-1.5 rounded-lg hover:bg-black/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {fileError && <p role="alert" className="px-5 py-3 text-red-600">
          {{ es: 'Revisa el archivo de la postal y vuelve a intentarlo.', eu: 'Egiaztatu fitxategia eta saiatu berriro.', en: 'Check the project file and try again.' }[lang]}
        </p>}
        <div className="flex-1 overflow-y-auto p-5">
          {projects.length === 0 ? (
            <div className="py-16 text-center text-sm opacity-65">{t.projectsEmpty}</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.map((p) => (
                <div
                  key={p.id}
                  className={`rounded-xl border overflow-hidden flex flex-col ${
                    p.id === currentProjectId ? 'ring-2 ring-[#C9A24D]' : ''
                  }`}
                  style={{
                    backgroundColor: 'var(--bg-panel-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onOpenProject(p.id)}
                    className="aspect-[4/3] w-full bg-[#0E2F24] overflow-hidden relative"
                  >
                    {p.thumbnailDataUrl ? (
                      <img src={p.thumbnailDataUrl} alt={p.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-white/60">
                        {p.name}
                      </div>
                    )}
                  </button>
                  <div className="p-3 space-y-2">
                    {editingId === p.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          onRenameProject(p.id, editVal);
                          setEditingId(null);
                        }}
                        className="flex gap-1"
                      >
                        <input
                          type="text"
                          value={editVal}
                          onChange={(e) => setEditVal(e.target.value)}
                          autoFocus
                          className="flex-1 px-2 py-1 text-xs rounded border bg-transparent"
                          style={{ borderColor: 'var(--border-strong)' }}
                        />
                        <button type="submit" className="px-2 py-1 text-xs rounded bg-[#C9A24D] text-[#0E2F24] font-semibold">
                          OK
                        </button>
                      </form>
                    ) : (
                      <div className="text-sm font-semibold truncate">{p.name}</div>
                    )}
                    <div className="text-[11px] font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                      {new Date(p.updatedAt).toLocaleDateString()} · {p.width}×{p.height}
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <button
                        type="button"
                        onClick={() => onOpenProject(p.id)}
                        className="text-xs font-semibold text-[#C9A24D] hover:underline"
                      >
                        {t.open}
                      </button>
                      <div className="flex items-center gap-1">
                        <button type="button" className="p-1 rounded hover:bg-black/10"
                          title={t.exportProjectJson} aria-label={`${t.exportProjectJson} · ${p.name}`}
                          onClick={async () => {
                            setFileError(false);
                            try { await onExportProject(p.id); } catch { setFileError(true); }
                          }}>
                          <FileDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(p.id);
                            setEditVal(p.name);
                          }}
                          aria-label={`Renombrar ${p.name}`}
                          className="p-1 rounded hover:bg-black/10"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateProject(p.id)}
                          aria-label={`Duplicar ${p.name}`}
                          className="p-1 rounded hover:bg-black/10"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`${t.delete} · ${p.name}?`)) onDeleteProject(p.id);
                          }}
                          aria-label={`Eliminar ${p.name}`}
                          className="p-1 rounded text-red-600 hover:bg-red-500/15"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
