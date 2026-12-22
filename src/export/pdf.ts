// Real PDF files (not the print dialog): the band leader's guide, a lyrics &
// chords sheet (Vietnamese and English), the full score and every instrument
// part with the melody + lyrics printed above it. Notation is engraved by
// OpenSheetMusicDisplay on A4 pages and placed in the PDF at print resolution,
// so Vietnamese letters always look exactly as on screen.

import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import type { Part, Score } from '../core/model';
import { scoreToMusicXML } from '../core/musicxml-write';
import { getSyl, lineCount, singableNotes, wordJoiner } from '../core/lyrics';
import { chordName } from '../core/theory';
import { INSTRUMENTS } from '../arrange/instruments';
import { bandGuide, type BandGuide } from '../arrange/band-guide';
import { t, localizeScore } from '../ui/i18n';
import { safeName } from './exporters';
import { ENGRAVING_OPTIONS, applyEngraving, pageZoom, renderClear } from './engraving';

const A4 = { w: 595.28, h: 841.89 };   // points
const PX = 2;                             // canvas pixels per point for text pages (≈144 dpi)
const NOTATION_PX = 3.5;                  // notation pages (≈250 dpi): small lyrics and accents stay sharp in print

/** a text page still on its canvas, or a notation page already encoded (keeps memory low on phones) */
type Page = HTMLCanvasElement | string;

// ------------------------------------------------------------------ helpers
function newCanvas(px = PX): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = Math.round(A4.w * px);
  c.height = Math.round(A4.h * px);
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.scale(px, px);
  g.textBaseline = 'alphabetic';
  return { c, g };
}

const FONT = '"Times New Roman", "Noto Serif", "DejaVu Serif", serif';
const SANS = '"Segoe UI", "Helvetica Neue", Arial, "Noto Sans", sans-serif';

function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const tryLine = cur ? `${cur} ${w}` : w;
    if (g.measureText(tryLine).width > width && cur) { lines.push(cur); cur = w; } else cur = tryLine;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Simple flowing text layout over as many pages as needed. */
class Writer {
  pages: Page[] = [];
  g!: CanvasRenderingContext2D;
  y = 0;
  readonly margin = 42;
  constructor(private header: string) { this.page(); }
  page() {
    const { c, g } = newCanvas();
    this.pages.push(c);
    this.g = g;
    this.y = this.margin;
    if (this.pages.length > 1) {
      g.font = `9px ${SANS}`; g.fillStyle = '#777';
      g.fillText(this.header, this.margin, 26);
      g.fillText(String(this.pages.length), A4.w - this.margin - 10, 26);
    }
  }
  need(h: number) { if (this.y + h > A4.h - this.margin) this.page(); }
  text(s: string, opt: { size?: number; bold?: boolean; italic?: boolean; color?: string; indent?: number; font?: string; gap?: number } = {}) {
    const size = opt.size ?? 11;
    const g = this.g;
    g.font = `${opt.italic ? 'italic ' : ''}${opt.bold ? 'bold ' : ''}${size}px ${opt.font ?? SANS}`;
    const x = this.margin + (opt.indent ?? 0);
    const lines = wrap(g, s, A4.w - this.margin - x);
    for (const l of lines) {
      this.need(size * 1.35);
      this.g.font = `${opt.italic ? 'italic ' : ''}${opt.bold ? 'bold ' : ''}${size}px ${opt.font ?? SANS}`;
      this.g.fillStyle = opt.color ?? '#111';
      this.y += size * 1.05;
      this.g.fillText(l, x, this.y);
      this.y += size * 0.3;
    }
    this.y += opt.gap ?? 0;
  }
  rule() { this.need(8); this.g.strokeStyle = '#ccc'; this.g.lineWidth = 0.6; this.g.beginPath(); this.g.moveTo(this.margin, this.y + 3); this.g.lineTo(A4.w - this.margin, this.y + 3); this.g.stroke(); this.y += 8; }
}

const MOOD_COLOR: Record<string, string> = { STILL: '#2f6db5', GENTLE: '#3c8d8d', BUILD: '#b7791f', STRONG: '#c05621', CLIMAX: '#b91c1c', ENDING: '#555' };

// ------------------------------------------------------------------ guide pages
export function guidePages(g: BandGuide): Page[] {
  const w = new Writer(`${g.title} – ${t("Band leader's guide")}`);
  w.text(g.title, { size: 22, bold: true, font: FONT });
  w.text(t("Band leader's guide"), { size: 13, color: '#555' });
  w.text(t(g.facts), { size: 10, color: '#555', gap: 6 });
  for (const r of g.rows) {
    const playersH = 16 + r.players.length * 13 + (r.resting.length ? 14 : 0) + 30;
    w.need(Math.min(playersH, A4.h - 2 * w.margin));
    // letter box + header line
    const gx = w.g;
    w.y += 4;
    gx.strokeStyle = '#111'; gx.lineWidth = 1.2;
    gx.strokeRect(w.margin, w.y, 22, 20);
    gx.font = `bold 13px ${SANS}`; gx.fillStyle = '#111';
    gx.fillText(r.letter, w.margin + 11 - gx.measureText(r.letter).width / 2, w.y + 15);
    gx.font = `bold 12px ${SANS}`;
    const head = `${t(r.label)}   ${t(r.bars)}   ${r.time}`;
    gx.fillText(head, w.margin + 30, w.y + 14);
    const hw = gx.measureText(head).width;
    gx.font = `13px ${SANS}`;
    const dots = '●'.repeat(r.level) + '○'.repeat(5 - r.level);
    gx.fillStyle = MOOD_COLOR[r.mood] ?? '#111';
    gx.fillText(dots, w.margin + 40 + hw, w.y + 14);
    gx.font = `bold 12px ${SANS}`;
    gx.fillText(t(r.mood), w.margin + 48 + hw + gx.measureText(dots).width, w.y + 14);
    w.y += 24;
    w.text(`${t('Leader')}: ${t(r.cue)}`, { size: 10.5, bold: true, color: MOOD_COLOR[r.mood] ?? '#111', indent: 30 });
    for (const p of r.players) w.text(`• ${t(p.name)}: ${t(p.action)}`, { size: 10, indent: 30 });
    if (r.resting.length) w.text(`${t('Resting')}: ${r.resting.map((x) => t(x)).join(', ')}`, { size: 9.5, color: '#777', indent: 30 });
    if (r.chords) w.text(`${t('Chords')}: ${r.chords}`, { size: 9.5, color: '#333', indent: 30, font: FONT });
    w.rule();
  }
  w.y += 6;
  w.text(t('How to read the parts'), { size: 13, bold: true, gap: 2 });
  for (const h of g.howTo) w.text(`• ${t(h)}`, { size: 10, indent: 6 });
  return w.pages;
}

// ------------------------------------------------------------------ lyrics & chords sheet
interface Word { text: string; chord?: string }

/** Lyrics of the arrangement, phrase by phrase, chords over the first lyric line; the other lines (e.g. English) underneath. */
export function lyricSheetPages(score: Score): Page[] | null {
  const mel = score.parts.find((p) => p.notes.some((n) => n.lyric || n.moreLyrics?.some(Boolean)));
  if (!mel) return null;
  const w = new Writer(`${score.title} – ${t('Lyrics & chords')}`);
  w.text(score.title, { size: 20, bold: true, font: FONT });
  w.text(t('Lyrics & chords'), { size: 12, color: '#555', gap: 8 });
  const sing = singableNotes(mel.notes);
  const groups = phraseGroups(score, sing);
  for (const sec of score.sections) {
    const ns = groups.get(sec.id) ?? [];
    const lines = lineCount(ns);
    if (!lines) continue;
    const chords = score.chords.filter((c) => c.start >= sec.start - 1e-6 && c.start < sec.end - 1e-6);
    const rows: Word[][] = [];
    for (let l = 0; l < lines; l++) {
      const words: Word[] = [];
      const joiner = wordJoiner(mel.notes, l);
      let cur: Word | null = null;
      let ci = 0;
      for (const n of ns) {
        let chord = '';
        if (l === 0) while (ci < chords.length && chords[ci].start <= n.start + 1e-6) { chord += (chord ? ' ' : '') + chordName(chords[ci], score.keyFifths); ci++; }
        const s = getSyl(n, l);
        if (!s) { if (chord && cur) cur.chord = (cur.chord ? cur.chord + ' ' : '') + chord; continue; }
        if (!cur || s.syllabic === 'single' || s.syllabic === 'begin') { cur = { text: s.text, chord: chord || undefined }; words.push(cur); }
        else { if (chord) cur.chord = (cur.chord ?? '') + (cur.chord ? ' ' : '') + chord; cur.text += joiner + s.text; }
        if (s.syllabic === 'single' || s.syllabic === 'end') cur = null;
      }
      rows.push(words);
    }
    w.need(60);
    w.text(`[${sec.rehearsal ?? ''}] ${t(sec.label)}`, { size: 10, bold: true, color: '#555' });
    rows.forEach((words, l) => {
      const g = w.g;
      const size = l === 0 ? 13 : 11.5;
      const font = `${l === 0 ? '' : 'italic '}${size}px ${FONT}`;
      const chordFont = `bold 10.5px ${SANS}`;
      let x = w.margin + 8;
      const lineH = l === 0 ? size + 14 : size + 5;
      w.need(lineH + 4);
      let base = w.y + lineH;
      for (const wd of words) {
        g.font = font;
        const ww = g.measureText(wd.text + ' ').width;
        g.font = chordFont;
        const cw = wd.chord ? g.measureText(wd.chord + ' ').width : 0;
        const adv = Math.max(ww, cw);
        if (x + adv > A4.w - w.margin) { w.y = base; w.need(lineH + 4); base = w.y + lineH; x = w.margin + 8; }
        if (wd.chord) { g.font = chordFont; g.fillStyle = '#b45309'; g.fillText(wd.chord, x, base - size - 2); }
        g.font = font; g.fillStyle = l === 0 ? '#111' : '#444';
        g.fillText(wd.text, x, base);
        x += adv;
      }
      w.y = base + 4;
    });
    w.y += 8;
  }
  return w.pages;
}

/**
 * Notes per section for the lyric sheet. A pickup (the last few notes of a
 * section after its final long note, inside its last measure) starts the next
 * line of words, as it is sung.
 */
function phraseGroups(score: Score, sing: Score['parts'][number]['notes']): Map<string, Score['parts'][number]['notes']> {
  const out = new Map<string, Score['parts'][number]['notes']>();
  const beat = 4 / score.beatType;
  let carry: Score['parts'][number]['notes'] = [];
  score.sections.forEach((sec, i) => {
    const ns = [...carry, ...sing.filter((n) => n.start >= sec.start - 1e-6 && n.start < sec.end - 1e-6)];
    carry = [];
    const next = score.sections[i + 1];
    const lastBar = score.measures[sec.measureTo];
    if (next && sec.id === 'intro') { carry = ns; out.set(sec.id, []); return; } // only the pickup into verse 1 is sung there
    if (next && lastBar && ns.length > 1) {
      let k = ns.length - 1;
      while (k > 0 && ns[k].start >= lastBar.start - 1e-6 && ns[k - 1].dur < 1.5 * beat - 1e-6 && !(ns[k].start - (ns[k - 1].start + ns[k - 1].dur) > 1e-3)) k--;
      const longOrGap = k > 0 && (ns[k - 1].dur >= 1.5 * beat - 1e-6 || ns[k].start - (ns[k - 1].start + ns[k - 1].dur) > 1e-3);
      if (longOrGap && ns[k].start >= lastBar.start - 1e-6 && k < ns.length) carry = ns.splice(k);
    }
    out.set(sec.id, ns);
  });
  return out;
}

// ------------------------------------------------------------------ notation pages
async function svgToCanvas(svg: SVGElement): Promise<Page> {
  const clone = svg.cloneNode(true) as SVGElement;
  const wAttr = Number(svg.getAttribute('width')) || svg.getBoundingClientRect().width;
  const hAttr = Number(svg.getAttribute('height')) || svg.getBoundingClientRect().height;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(wAttr));
  clone.setAttribute('height', String(hAttr));
  const src = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('Could not draw a notation page.')); img.src = url; });
    const { c, g } = newCanvas(NOTATION_PX);
    const scale = Math.min(A4.w / wAttr, A4.h / hAttr);
    g.drawImage(img, 0, 0, wAttr * scale, hAttr * scale);
    const data = c.toDataURL('image/jpeg', 0.88);
    c.width = c.height = 0; // free the pixels at once
    return data;
  } finally { URL.revokeObjectURL(url); }
}

/** Engrave MusicXML on A4 pages. */
export async function notationPages(xml: string): Promise<Page[]> {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:1100px;background:#fff;';
  document.body.appendChild(host);
  try {
    const osmd = new OpenSheetMusicDisplay(host, {
      autoResize: false, backend: 'svg', pageFormat: 'A4_P', pageBackgroundColor: '#FFFFFF', drawTitle: true, drawComposer: true, drawCredits: true,
      drawPartNames: true, drawingParameters: 'default', newSystemFromXML: false, newPageFromXML: false, ...ENGRAVING_OPTIONS,
    } as any);
    applyEngraving(osmd);
    await osmd.load(xml);
    osmd.zoom = pageZoom(osmd.Sheet.Staves.length);
    renderClear(osmd);
    // a full score that leaves half of every page empty is drawn a little smaller, so two systems fit
    const perPage = () => osmd.GraphicSheet.MusicPages.reduce((a, p) => a + p.MusicSystems.length, 0) / osmd.GraphicSheet.MusicPages.length;
    while (osmd.Sheet.Staves.length >= 4 && osmd.GraphicSheet.MusicPages.length > 1 && perPage() < 1.5 && osmd.zoom > 0.47) {
      osmd.zoom = osmd.zoom - 0.04;
      renderClear(osmd);
    }
    const svgs = Array.from(host.querySelectorAll('svg'));
    const pages: Page[] = [];
    for (const s of svgs) pages.push(await svgToCanvas(s));
    return pages;
  } finally { host.remove(); }
}

function pagesToPdf(pages: Page[]): Blob {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  pages.forEach((p, i) => {
    if (i) pdf.addPage();
    pdf.addImage(typeof p === 'string' ? p : p.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, A4.w, A4.h, undefined, 'FAST');
  });
  return pdf.output('blob');
}

// ------------------------------------------------------------------ public API
export function melodyPart(score: Score): Part | undefined {
  return score.parts.find((p) => p.instrumentId === 'leadVocal') ?? score.parts.find((p) => p.notes.some((n) => n.lyric)) ?? score.parts.find((p) => p.instrumentId === 'soprano');
}

/** MusicXML for one instrument part, with the melody and lyrics as a cue staff above it. */
export function partWithCueXml(score: Score, partId: string, withCue = true): string {
  const ls = localizeScore(score);
  const mel = melodyPart(ls);
  const part = ls.parts.find((p) => p.id === partId);
  if (!part) throw new Error('Part not found');
  if (!withCue || !mel || mel.id === partId || INSTRUMENTS[part.instrumentId]?.family === 'voice') return scoreToMusicXML(ls, { partIds: [partId] });
  const cue: Part = { ...mel, id: '__cue', name: t('Melody & lyrics'), texts: [], hairpins: [], dynamics: [] };
  const s: Score = { ...ls, parts: [cue, part] };
  return scoreToMusicXML(s);
}

export interface PdfItem { id: string; label: string; file: string }

export function pdfItems(score: Score): PdfItem[] {
  const base = safeName(score.title);
  const items: PdfItem[] = [
    { id: 'guide', label: t("Band leader's guide"), file: `${base}_00_${safeName(t('Band guide'))}.pdf` },
    { id: 'lyrics', label: t('Lyrics & chords'), file: `${base}_01_${safeName(t('Lyrics & chords'))}.pdf` },
    { id: 'full', label: t('Full conductor score'), file: `${base}_02_${safeName(t('Full score'))}.pdf` },
  ];
  score.parts.forEach((p, i) => items.push({ id: p.id, label: t(p.name), file: `${base}_${String(i + 3).padStart(2, '0')}_${safeName(t(p.name))}.pdf` }));
  return items;
}

async function pagesFor(score: Score, id: string, withCue: boolean): Promise<Page[]> {
  if (id === 'guide') return guidePages(bandGuide(score));
  if (id === 'lyrics') return lyricSheetPages(score) ?? [];
  if (id === 'full') return notationPages(scoreToMusicXML(localizeScore(score)));
  return notationPages(partWithCueXml(score, id, withCue));
}

export async function itemPdf(score: Score, id: string, withCue = true): Promise<Blob> {
  return pagesToPdf(await pagesFor(score, id, withCue));
}

/** Everything in one PDF: guide, lyrics & chords, full score, then every part. */
export async function bookPdf(score: Score, withCue = true, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const items = pdfItems(score);
  const pages: Page[] = [];
  for (let i = 0; i < items.length; i++) {
    onProgress?.(i, items.length);
    pages.push(...(await pagesFor(score, items[i].id, withCue)));
  }
  onProgress?.(items.length, items.length);
  return pagesToPdf(pages);
}

/** One PDF per instrument (and the guide, lyrics and full score) in a ZIP. */
export async function partsZip(score: Score, withCue = true, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const zip = new JSZip();
  const items = pdfItems(score);
  for (let i = 0; i < items.length; i++) {
    onProgress?.(i, items.length);
    const pages = await pagesFor(score, items[i].id, withCue);
    if (pages.length) zip.file(items[i].file, pagesToPdf(pages));
  }
  onProgress?.(items.length, items.length);
  return zip.generateAsync({ type: 'blob' });
}
