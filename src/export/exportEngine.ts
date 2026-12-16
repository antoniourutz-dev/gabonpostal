import type { ProjectDocument } from '../types/document';
import { renderDocumentToCanvas, sharedImageCache } from '../engine/renderer';
import { audioEngine } from '../audio/audioEngine';

export type ExportFormat = 'png' | 'jpeg' | 'gif' | 'webm' | 'mp4' | 'pdf';

export interface ExportCapabilities {
  canWebm: boolean;
  canMp4: boolean;
  canShareFiles: boolean;
  webmMime: string;
  mp4Mime: string;
}

export function detectExportCapabilities(): ExportCapabilities {
  const hasMR = typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined';
  const webmCandidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const mp4Candidates = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4'];

  const webmMime = hasMR ? webmCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '' : '';
  const mp4Mime = hasMR ? mp4Candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '' : '';

  return {
    canWebm: Boolean(webmMime),
    canMp4: Boolean(mp4Mime),
    canShareFiles: typeof navigator !== 'undefined' && typeof navigator.share === 'function',
    webmMime,
    mp4Mime,
  };
}

export async function exportStaticImage(
  doc: ProjectDocument,
  options: {
    format: 'png' | 'jpeg';
    scale: number;
    quality: number; // 0.5 to 1
    transparentBg: boolean;
    timeSec: number;
  }
): Promise<Blob> {
  await sharedImageCache.preloadDocument(doc);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(doc.width * options.scale);
  canvas.height = Math.round(doc.height * options.scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');

  ctx.scale(options.scale, options.scale);
  renderDocumentToCanvas(ctx, doc, options.timeSec, {
    transparentBg: options.format === 'png' && options.transparentBg,
    isPlaying: options.timeSec > 0,
  });

  const mime = options.format === 'jpeg' ? 'image/jpeg' : 'image/png';
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('No se pudo codificar la imagen.'))),
      mime,
      options.quality
    );
  });
}

export interface PrintSeries {
  field: string;
  messages: string[];
  signal: AbortSignal;
  progress: (percent: number) => void;
}

export async function exportPrintablePdf(doc: ProjectDocument, timeSec = 0, series?: PrintSeries): Promise<Blob> {
  const [{ jsPDF }] = await Promise.all([import('jspdf'), sharedImageCache.preloadDocument(doc)]);
  const canvas = document.createElement('canvas');
  const scale = 2;
  canvas.width = doc.width * scale;
  canvas.height = doc.height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  const orientation = doc.width >= doc.height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a5',
  });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const ratio = Math.min((pageW - 10) / doc.width, (pageH - 10) / doc.height);
  const drawW = doc.width * ratio;
  const drawH = doc.height * ratio;
  const pages = series?.messages.length ?? 1;
  for (let i = 0; i < pages; i++) {
    series?.signal.throwIfAborted();
    if (i) pdf.addPage('a5', orientation);
    const page = series ? {
      ...doc,
      items: doc.items.map(item => item.type === 'text' && item.id === series.field
        ? { ...item, text: series.messages[i] } : item),
    } : doc;
    renderDocumentToCanvas(ctx, page, timeSec, { isPlaying: timeSec > 0 });
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.94), 'JPEG',
      (pageW - drawW) / 2, (pageH - drawH) / 2, drawW, drawH, 'card-' + i);
    series?.progress(Math.round(100 * (i + 1) / pages));
    if (i + 1 < pages) await new Promise(resolve => setTimeout(resolve, 0));
  }
  return pdf.output('blob');
}

export async function exportAnimatedGif(
  doc: ProjectDocument,
  options: {
    duration: number;
    fps: number;
    maxWidth: number;
    onProgress: (pct: number) => void;
    signal?: AbortSignal;
  }
): Promise<Blob> {
  await sharedImageCache.preloadDocument(doc);
  options.signal?.throwIfAborted();
  const scale = Math.min(1, options.maxWidth / doc.width);
  const w = Math.max(160, Math.round(doc.width * scale));
  const h = Math.max(120, Math.round(doc.height * scale));
  const totalFrames = Math.max(6, Math.round(options.duration * options.fps));
  const delayMs = Math.round(1000 / options.fps);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  const worker = new Worker(new URL('./gifWorker.ts', import.meta.url), { type: 'module' });

  return new Promise<Blob>((resolve, reject) => {
    const cleanup = () => {
      worker.terminate();
    };

    if (options.signal) {
      options.signal.addEventListener('abort', () => {
        cleanup();
        reject(new DOMException('Exportación cancelada', 'AbortError'));
      });
    }

    worker.onerror = (err) => {
      cleanup();
      reject(new Error(err.message || 'Error en codificador GIF'));
    };

    let frameIdx = 0;
    worker.onmessage = (e: MessageEvent<{ type: string; progress?: number; bytes?: ArrayBuffer }>) => {
      // Only render after the worker acknowledges its last frame, even on slow devices.
      if (e.data.type === 'ready' || e.data.type === 'progress') {
        if (typeof e.data.progress === 'number') options.onProgress(e.data.progress);
        if (options.signal?.aborted) return;
        if (frameIdx >= totalFrames) {
          worker.postMessage({ type: 'finish' });
          return;
        }
        try {
          ctx.setTransform(scale, 0, 0, scale, 0, 0);
          renderDocumentToCanvas(ctx, doc, frameIdx / options.fps, { isPlaying: true });
          const rgba = ctx.getImageData(0, 0, w, h).data;
          worker.postMessage({ type: 'frame', index: frameIdx++, rgba }, [rgba.buffer]);
        } catch (error) {
          cleanup();
          reject(error);
        }
      } else if (e.data.type === 'done' && e.data.bytes) {
        const blob = new Blob([e.data.bytes], { type: 'image/gif' });
        cleanup();
        options.onProgress(100);
        resolve(blob);
      }
    };

    worker.postMessage({ type: 'init', width: w, height: h, delayMs, totalFrames });
  });
}

export async function exportVideoClip(
  doc: ProjectDocument,
  options: {
    format: 'webm' | 'mp4';
    duration: number;
    fps: number;
    scale: number;
    includeAudio: boolean;
    onProgress: (pct: number) => void;
    signal?: AbortSignal;
  }
): Promise<Blob> {
  const caps = detectExportCapabilities();
  const mimeType = options.format === 'mp4' ? caps.mp4Mime : caps.webmMime;
  if (!mimeType) {
    throw new Error(
      options.format === 'mp4'
        ? 'Tu navegador no dispone de codificador MP4 nativo; selecciona WebM o GIF.'
        : 'MediaRecorder WebM no soportado en este navegador.'
    );
  }

  await sharedImageCache.preloadDocument(doc);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(doc.width * options.scale);
  canvas.height = Math.round(doc.height * options.scale);
  const ctx = canvas.getContext('2d')!;

  options.signal?.throwIfAborted();
  const videoStream = canvas.captureStream(options.fps);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

  if (options.includeAudio) {
    const audioStreamBundle = audioEngine.createExportAudioStream();
    if (audioStreamBundle) {
      tracks.push(...audioStreamBundle.stream.getAudioTracks());
      await audioEngine.startMixPlayback(doc.audio, options.duration, audioStreamBundle.dest);
    }
  }

  const combined = new MediaStream(tracks);
  const recorder = new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 4_500_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  return new Promise<Blob>((resolve, reject) => {
    let rafId = 0;
    const startTs = performance.now();

    const abortHandler = () => {
      cancelAnimationFrame(rafId);
      tracks.forEach(track => track.stop());
      audioEngine.stopAll();
      if (recorder.state !== 'inactive') recorder.stop();
      reject(new DOMException('Exportación cancelada', 'AbortError'));
    };

    if (options.signal?.aborted) return abortHandler();
    options.signal?.addEventListener('abort', abortHandler, { once: true });

    recorder.onerror = () => {
      cancelAnimationFrame(rafId);
      tracks.forEach(track => track.stop());
      audioEngine.stopAll();
      reject(new Error('No se pudo grabar el vídeo.'));
    };
    recorder.onstop = () => {
      tracks.forEach(track => track.stop());
      audioEngine.stopAll();
      if (options.signal?.aborted) return;
      options.onProgress(100);
      resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
    };

    recorder.start(120);

    const step = (now: number) => {
      if (options.signal?.aborted) return;
      const elapsedSec = (now - startTs) / 1000;
      const pct = Math.min(99, Math.round((elapsedSec / options.duration) * 100));
      options.onProgress(pct);

      ctx.save();
      ctx.setTransform(options.scale, 0, 0, options.scale, 0, 0);
      renderDocumentToCanvas(ctx, doc, Math.min(elapsedSec, options.duration), { isPlaying: true });
      ctx.restore();

      if (elapsedSec >= options.duration) {
        recorder.stop();
      } else {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
  });
}

export function generateProjectThumbnail(doc: ProjectDocument): string {
  try {
    const canvas = document.createElement('canvas');
    const w = 320;
    const h = Math.round((doc.height / doc.width) * w);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.scale(w / doc.width, h / doc.height);
    renderDocumentToCanvas(ctx, doc, 0, { isPlaying: false });
    return canvas.toDataURL('image/jpeg', 0.78);
  } catch {
    return '';
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function shareBlobIfSupported(blob: Blob, filename: string, title: string): Promise<boolean> {
  if (!navigator.share) return false;
  try {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title, files: [file] });
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
