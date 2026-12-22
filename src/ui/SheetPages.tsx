import { useEffect, useRef, useState } from 'react';
import { t } from './i18n';
import type { FileMeta } from '../storage/db';

/** The uploaded sheet a source was read from: same name, or the only one. */
export function originalSheet(files: FileMeta[], sourceFileName?: string): FileMeta | undefined {
  const sheets = files.filter((f) => f.kind === 'pdf' || f.kind === 'image');
  return sheets.find((f) => sourceFileName?.startsWith(f.name.replace(/\.[^.]+$/, ''))) ?? (sheets.length === 1 ? sheets[0] : undefined);
}

/** The original printed pages, for comparing note by note. */
export function SheetPages({ file, zoom, getFile }: { file: FileMeta; zoom: number; getFile: (f: FileMeta) => Promise<Blob | null> }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'busy' | 'ok' | string>('busy');
  useEffect(() => {
    let off = false;
    const urls: string[] = [];
    (async () => {
      setState('busy');
      const blob = await getFile(file);
      if (off || !host.current) return;
      if (!blob) { setState(t('File is not on this device yet. Sign in and sync to download it.')); return; }
      host.current.innerHTML = '';
      if (file.kind === 'image') {
        const img = new Image();
        urls.push(URL.createObjectURL(blob));
        img.src = urls[0];
        img.alt = file.name;
        host.current.append(img);
      } else {
        const pdfjs: any = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
        for (let p = 1; p <= doc.numPages && !off; p++) {
          const page = await doc.getPage(p);
          const vp = page.getViewport({ scale: 2 });
          const c = document.createElement('canvas');
          c.width = vp.width; c.height = vp.height;
          await page.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: vp }).promise;
          if (!off) host.current?.append(c);
        }
      }
      if (!off) setState('ok');
    })().catch((e) => !off && setState(String(e?.message ?? e)));
    return () => { off = true; urls.forEach((u) => URL.revokeObjectURL(u)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file.id]);
  return (
    <div className="sheet-pages" style={{ ['--sheet-zoom' as any]: `${Math.round(zoom * 118)}%` }}>
      {state === 'busy' ? <p className="muted small">{t('Opening the original…')}</p> : state !== 'ok' && <p className="error">{state}</p>}
      <div ref={host} />
    </div>
  );
}
