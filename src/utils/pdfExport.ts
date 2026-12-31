import { jsPDF } from 'jspdf';
import { GroceryItem, LanguageCode } from '../types/grocery';
import { formatMonthLabel } from './storage';

export type PdfExportMode = 'checklist' | 'status';

export interface PdfExportOptions {
  mode: PdfExportMode;
  items: GroceryItem[];
  monthKey: string;
  monthlyBudget: number;
  lang: LanguageCode;
  listTitle?: string;
}

export interface GeneratedPdfResult {
  fileName: string;
  blob: Blob;
  file: File;
}

// 150 DPI A4 dimensions in pixels (210mm x 297mm)
const PAGE_W = 1240;
const PAGE_H = 1754;
const MARGIN_X = 72;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const HEADER_BLUE = '#16A34A';
const DARK_BLUE = '#157A33';
const LIGHT_BLUE_BG = '#E8F8EE';
const BORDER_COLOR = '#DCE2EC';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#5A6070';

function createPageCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas for PDF rendering.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  return { canvas, ctx };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBrandLogo(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  drawRoundedRect(ctx, x, y, 54, 54, 14);
  ctx.fillStyle = HEADER_BLUE;
  ctx.fill();

  // Basket outline inside blue badge
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 14, y + 23);
  ctx.lineTo(x + 40, y + 23);
  ctx.lineTo(x + 37, y + 41);
  ctx.lineTo(x + 17, y + 41);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x + 27, y + 23, 6.5, Math.PI, 0, false);
  ctx.stroke();
  ctx.restore();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

function drawTableHeader(
  ctx: CanvasRenderingContext2D,
  y: number,
  mode: PdfExportMode
): number {
  drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, 48, 8);
  ctx.fillStyle = HEADER_BLUE;
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px "Plus Jakarta Sans", "Noto Sans Telugu", sans-serif';
  ctx.textBaseline = 'middle';

  const midY = y + 24;
  ctx.fillText('Done', MARGIN_X + 14, midY);
  ctx.fillText('Category', MARGIN_X + 92, midY);
  ctx.fillText('Product (Telugu & English)', MARGIN_X + 300, midY);
  ctx.fillText('Qty', MARGIN_X + 760, midY);
  ctx.fillText('Est. ₹', MARGIN_X + 910, midY);
  ctx.fillText(mode === 'status' ? 'Status' : 'Tick', MARGIN_X + 1015, midY);

  return y + 54;
}

export async function generateGroceryPdf({
  mode,
  items,
  monthKey,
  monthlyBudget,
  lang,
  listTitle,
}: PdfExportOptions): Promise<GeneratedPdfResult> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const monthLabel = formatMonthLabel(monthKey, 'en');
  const monthLabelTe = formatMonthLabel(monthKey, 'te');
  const generatedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const sortedItems = [...items].sort((a, b) =>
    (a.cat || '').localeCompare(b.cat || '')
  );

  const totalItems = sortedItems.length;
  const purchasedCount = sortedItems.filter((i) => i.purchased).length;
  const pendingCount = totalItems - purchasedCount;
  const estimatedTotal = sortedItems.reduce(
    (sum, i) => sum + (Number(i.price) || 0),
    0
  );
  const remainingBudget = monthlyBudget - estimatedTotal;

  const pages: HTMLCanvasElement[] = [];
  let current = createPageCanvas();
  pages.push(current.canvas);
  let ctx = current.ctx;

  // --- Page 1 Header ---
  drawBrandLogo(ctx, MARGIN_X, 56);

  ctx.fillStyle = DARK_BLUE;
  ctx.font = '700 32px "Plus Jakarta Sans", "Noto Sans Telugu", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('Mana Grocery — మన సరుకుల జాబితా', MARGIN_X + 72, 54);

  ctx.fillStyle = TEXT_MUTED;
  ctx.font = '500 20px "Plus Jakarta Sans", "Noto Sans Telugu", sans-serif';
  const docSubtitle =
    listTitle ||
    (mode === 'checklist'
      ? 'Monthly Grocery Shopping Checklist'
      : 'Monthly Grocery Purchase Status Report');
  ctx.fillText(
    `${docSubtitle}  |  ${monthLabel} (${monthLabelTe})`,
    MARGIN_X + 72,
    94
  );

  ctx.textAlign = 'right';
  ctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Generated: ${generatedDate}`, PAGE_W - MARGIN_X, 62);
  ctx.fillText(
    mode === 'checklist' ? 'Mode: Printable Checklist' : 'Mode: Purchase Status',
    PAGE_W - MARGIN_X,
    88
  );
  ctx.textAlign = 'left';

  // --- Budget & Summary Strip ---
  const summaryY = 142;
  drawRoundedRect(ctx, MARGIN_X, summaryY, CONTENT_W, 108, 12);
  ctx.fillStyle = '#F2F2F7';
  ctx.fill();
  ctx.strokeStyle = BORDER_COLOR;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const summaryCols = [
    {
      label: lang === 'te' ? 'మొత్తం (Items)' : 'Total Items',
      val: `${totalItems} (${purchasedCount} Done / ${pendingCount} Left)`,
    },
    {
      label: lang === 'te' ? 'అంచనా ఖర్చు (Est. Cost)' : 'Estimated Cost',
      val: `₹${estimatedTotal.toLocaleString('en-IN')}`,
    },
    {
      label: lang === 'te' ? 'నెలవారీ బడ్జెట్ (Budget)' : 'Monthly Budget',
      val: `₹${monthlyBudget.toLocaleString('en-IN')}`,
    },
    {
      label: lang === 'te' ? 'మిగిలిన బడ్జెట్ (Remaining)' : 'Remaining Budget',
      val: `${remainingBudget < 0 ? '-' : ''}₹${Math.abs(remainingBudget).toLocaleString('en-IN')}`,
    },
  ];

  const colW = CONTENT_W / summaryCols.length;
  summaryCols.forEach((col, i) => {
    const cx = MARGIN_X + 20 + i * colW;
    ctx.fillStyle = TEXT_MUTED;
    ctx.font = '600 16px "Plus Jakarta Sans", "Noto Sans Telugu", sans-serif';
    ctx.fillText(col.label, cx, summaryY + 22);

    ctx.fillStyle = i === 3 && remainingBudget < 0 ? '#D70015' : TEXT_DARK;
    ctx.font = '700 22px "Plus Jakarta Sans", "JetBrains Mono", sans-serif';
    ctx.fillText(truncateText(ctx, col.val, colW - 28), cx, summaryY + 54);
  });

  // --- Table Rows ---
  let y = drawTableHeader(ctx, summaryY + 130, mode);
  const ROW_H = 68;
  const BOTTOM_LIMIT = PAGE_H - 96;

  if (sortedItems.length === 0) {
    ctx.fillStyle = TEXT_MUTED;
    ctx.font = '500 22px "Plus Jakarta Sans", "Noto Sans Telugu", sans-serif';
    ctx.fillText('No grocery items in this month list yet.', MARGIN_X + 20, y + 32);
  } else {
    sortedItems.forEach((item, index) => {
      if (y + ROW_H > BOTTOM_LIMIT) {
        current = createPageCanvas();
        pages.push(current.canvas);
        ctx = current.ctx;

        ctx.fillStyle = HEADER_BLUE;
        ctx.font = '700 22px "Plus Jakarta Sans", "Noto Sans Telugu", sans-serif';
        ctx.textBaseline = 'top';
        ctx.fillText(`Mana Grocery — ${monthLabel}`, MARGIN_X, 48);
        y = drawTableHeader(ctx, 94, mode);
      }

      const isTicked = mode === 'status' && item.purchased;

      // Row background
      if (isTicked) {
        ctx.fillStyle = LIGHT_BLUE_BG;
        ctx.fillRect(MARGIN_X, y, CONTENT_W, ROW_H);
      } else if (index % 2 === 1) {
        ctx.fillStyle = '#F7F9FC';
        ctx.fillRect(MARGIN_X, y, CONTENT_W, ROW_H);
      }

      // Row bottom border
      ctx.strokeStyle = BORDER_COLOR;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, y + ROW_H);
      ctx.lineTo(MARGIN_X + CONTENT_W, y + ROW_H);
      ctx.stroke();

      // Checkbox
      const boxX = MARGIN_X + 20;
      const boxY = y + 20;
      drawRoundedRect(ctx, boxX, boxY, 26, 26, 5);
      if (isTicked) {
        ctx.fillStyle = HEADER_BLUE;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(boxX + 6, boxY + 13);
        ctx.lineTo(boxX + 11, boxY + 18);
        ctx.lineTo(boxX + 20, boxY + 8);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#7A8699';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Category
      ctx.fillStyle = TEXT_MUTED;
      ctx.font = '500 17px "Plus Jakarta Sans", "Noto Sans Telugu", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, item.cat || 'General', 190), MARGIN_X + 92, y + 34);

      // Telugu + English Product Name
      const primaryName = item.te || item.en;
      const secondaryName = item.te && item.en && item.te !== item.en ? item.en : '';

      ctx.fillStyle = isTicked ? '#5A6070' : TEXT_DARK;
      ctx.font = '600 20px "Noto Sans Telugu", "Plus Jakarta Sans", sans-serif';
      const drawnPrimary = truncateText(ctx, primaryName, 435);
      ctx.fillText(drawnPrimary, MARGIN_X + 300, secondaryName ? y + 23 : y + 34);

      if (isTicked) {
        const w = ctx.measureText(drawnPrimary).width;
        ctx.strokeStyle = '#5A6070';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(MARGIN_X + 300, secondaryName ? y + 24 : y + 35);
        ctx.lineTo(MARGIN_X + 300 + w, secondaryName ? y + 24 : y + 35);
        ctx.stroke();
      }

      if (secondaryName) {
        ctx.fillStyle = TEXT_MUTED;
        ctx.font = '400 16px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(truncateText(ctx, secondaryName, 435), MARGIN_X + 300, y + 48);
      }

      // Qty
      ctx.fillStyle = TEXT_DARK;
      ctx.font = '600 18px "JetBrains Mono", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(truncateText(ctx, item.qty, 135), MARGIN_X + 760, y + 34);

      // Price
      ctx.fillStyle = TEXT_DARK;
      ctx.font = '500 18px "JetBrains Mono", sans-serif';
      ctx.fillText(
        item.price > 0 ? `₹${item.price.toLocaleString('en-IN')}` : '—',
        MARGIN_X + 910,
        y + 34
      );

      // Status column
      if (mode === 'status') {
        ctx.fillStyle = item.purchased ? '#1F7A34' : '#9A4800';
        ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(item.purchased ? 'Purchased' : 'Pending', MARGIN_X + 1008, y + 34);
      } else {
        ctx.strokeStyle = '#7A8699';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(MARGIN_X + 1022, y + 24, 20, 20);
      }

      y += ROW_H;
    });
  }

  // --- Stamp Page Numbers on Every Page ---
  const totalPages = pages.length;
  pages.forEach((canvas, idx) => {
    const pCtx = canvas.getContext('2d');
    if (!pCtx) return;
    pCtx.fillStyle = TEXT_MUTED;
    pCtx.font = '500 16px "Plus Jakarta Sans", "Noto Sans Telugu", sans-serif';
    pCtx.textBaseline = 'middle';
    pCtx.fillText('Mana Grocery · మన సరుకుల జాబితా', MARGIN_X, PAGE_H - 46);
    pCtx.textAlign = 'right';
    pCtx.fillText(`Page ${idx + 1} of ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 46);
    pCtx.textAlign = 'left';
  });

  // Build A4 PDF via jsPDF
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  pages.forEach((canvas, idx) => {
    if (idx > 0) pdf.addPage('a4', 'portrait');
    const imgData = canvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
  });

  const prefix = mode === 'checklist' ? 'Checklist' : 'Purchase_Status';
  const fileName = `Mana_Grocery_${prefix}_${monthKey}.pdf`;
  const blob = pdf.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });

  return { fileName, blob, file };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
