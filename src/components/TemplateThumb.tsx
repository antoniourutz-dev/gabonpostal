import { useEffect, useRef } from 'react';
import type { TemplateDefinition } from '../templates/templatesCatalog';
import { renderDocumentToCanvas, sharedImageCache } from '../engine/renderer';

interface TemplateThumbProps {
  template: TemplateDefinition;
  width?: number;
  height?: number;
  className?: string;
}

export function TemplateThumb({ template, width = 280, height = 210, className = '' }: TemplateThumbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    const doc = template.build();
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas || !active) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(width / doc.width, 0, 0, height / doc.height, 0, 0);
      renderDocumentToCanvas(ctx, doc, 0.5, { isPlaying: false });
      ctx.restore();
    };

    sharedImageCache.preloadDocument(doc).then(draw);
    return () => {
      active = false;
    };
  }, [template, width, height]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={`block w-full h-full object-cover ${className}`}
      aria-hidden="true"
    />
  );
}
