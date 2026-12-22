import { useEffect, useRef, useState } from 'react';
import { t } from './i18n';
import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import { ENGRAVING_OPTIONS, applyEngraving, renderClear } from '../export/engraving';

/** Renders MusicXML with OpenSheetMusicDisplay and follows playback with a cursor. */
export function ScoreView({ xml, zoom = 1, positionQ, compact, onReady, className }: { xml: string; zoom?: number; positionQ?: number | null; compact?: boolean; onReady?: (osmd: OpenSheetMusicDisplay) => void; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null);
  const lastQ = useRef(-1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    if (!host.current) return;
    let cancelled = false;
    setBusy(true);
    setError(null);
    host.current.innerHTML = '';
    const osmd = new OpenSheetMusicDisplay(host.current, {
      autoResize: true, backend: 'svg', drawTitle: !compact, drawSubtitle: false, drawComposer: !compact, drawCredits: !compact,
      drawingParameters: compact ? 'compacttight' : 'default', followCursor: true, cursorsOptions: [{ type: 0, color: '#f5a524', alpha: 0.45, follow: true }], ...ENGRAVING_OPTIONS,
    } as any);
    applyEngraving(osmd);
    osmdRef.current = osmd;
    osmd.load(xml).then(() => {
      if (cancelled) return;
      osmd.zoom = zoom;
      renderClear(osmd);
      lastQ.current = -1;
      setBusy(false);
      onReady?.(osmd);
    }).catch((e) => { if (!cancelled) { setError(String(e?.message ?? e)); setBusy(false); } });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [xml, compact]);

  useEffect(() => {
    const o = osmdRef.current;
    if (!o || busy) return;
    try { o.zoom = zoom; renderClear(o); lastQ.current = -1; } catch { /* ignore */ }
  }, [zoom, busy]);

  useEffect(() => {
    const o = osmdRef.current;
    if (!o || busy) return;
    try {
      if (positionQ === null || positionQ === undefined) { o.cursor.hide(); lastQ.current = -1; return; }
      if (lastQ.current < 0 || positionQ < lastQ.current) { o.cursor.reset(); o.cursor.show(); }
      const ts = () => (o.cursor.iterator.currentTimeStamp?.RealValue ?? 0) * 4;
      let guard = 0;
      while (!o.cursor.iterator.EndReached && guard++ < 64) {
        const it = o.cursor.iterator.clone();
        it.moveToNext();
        const nextT = (it.currentTimeStamp?.RealValue ?? 0) * 4;
        if (it.EndReached || nextT > positionQ + 1e-3) break;
        o.cursor.next();
      }
      void ts;
      lastQ.current = positionQ;
    } catch { /* cursor is best-effort */ }
  }, [positionQ, busy]);

  return (
    <div className={`score-view ${className ?? ''}`}>
      {busy && <div className="score-busy">{t('Rendering notation…')}</div>}
      {error && <div className="error">Could not render notation: {error}</div>}
      <div ref={host} className="score-host" />
    </div>
  );
}
