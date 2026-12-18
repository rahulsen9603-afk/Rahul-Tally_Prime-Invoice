import {
  amountInWords,
  formatINR,
  formatQtyNum,
  InvoiceBill,
  InvoiceSettings,
  PaperSizeId,
  round2,
} from './tallyData';

const MASTER_W = 792;
const MASTER_H = 612;

export const PAPER_SIZES: Record<PaperSizeId, { w: number; h: number }> = {
  letter_land: { w: 792, h: 612 },
  a4_land: { w: 841.89, h: 595.28 },
  a4_port: { w: 595.28, h: 841.89 },
  letter_port: { w: 612, h: 792 },
};

const W_REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];

function textWidth(str: string, size: number, bold: boolean): number {
  const tbl = bold ? W_BOLD : W_REG;
  let sum = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    sum += c >= 32 && c <= 126 ? tbl[c - 32] : 556;
  }
  return (sum * size) / 1000;
}

function wrapText(str: string, maxWidth: number, size: number, bold: boolean): string[] {
  const words = String(str || '').trim().split(' ').filter(Boolean);
  if (!words.length) return [''];
  const lines: string[] = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = cur + ' ' + words[i];
    if (textWidth(test, size, bold) <= maxWidth) cur = test;
    else {
      lines.push(cur);
      cur = words[i];
    }
  }
  lines.push(cur);
  return lines;
}

function sanitizeWinAnsi(str: string): string {
  let out = '';
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out += c >= 32 && c <= 126 ? s[i] : ' ';
  }
  return out;
}

export function safeFileName(name: string): string {
  return String(name || 'invoice').replace(/[\\/:*?"<>|]/g, '_');
}

export function escXml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export type DrawCmd =
  | { type: 'fillRect'; x: number; y: number; w: number; h: number; color: string }
  | { type: 'rect'; x: number; y: number; w: number; h: number; lw: number }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; lw: number }
  | { type: 'rupee'; x: number; y: number; size: number }
  | {
      type: 'text';
      x: number;
      y: number;
      str: string;
      size: number;
      bold: boolean;
      align: 'left' | 'right' | 'center';
      underline: boolean;
      italic: boolean;
    };

export function buildInvoicePages(bill: InvoiceBill, settings: InvoiceSettings): DrawCmd[][] {
  const L = 39.6;
  const R = 716.4;
  const W = R - L;
  const MID = 379.7;
  const RMID = 547.9;
  const GT_TOP = 256.2;
  const GT_HDR_H = 18.7;
  const GT_BODY_TOP = 280.7;
  const GT_TOT_Y = 398.8;
  const GT_BOT = 409.7;
  const cols = [L, 52.9, 335.0, 385.7, 419.3, 441.5, 492.1, 542.8, 565.0, 604.2, 626.4, 665.6, R];

  const shadeMode = settings.shade || 'rows_sgst';
  const shadeSgstOnly = shadeMode === 'sgst_only';
  const shadeZebra = shadeMode === 'rows_sgst' || shadeMode === 'all_tint';
  const shadeHdrTot = shadeMode === 'all_tint';
  const GREY_TALLY = '#EFEFEF';
  const GREY_HDR = '#EAECEF';

  const wrappedItems = bill.items.map((it) => ({
    ...it,
    descLines: wrapText(it.desc, cols[2] - cols[1] - 7, 7.9, true),
  }));

  const lineH = 9.6;
  const MAX_ITEM_AREA_H = 358 - GT_BODY_TOP;
  const itemChunks: typeof wrappedItems[] = [];
  let curChunk: typeof wrappedItems = [];
  let curH = 0;

  for (const wi of wrappedItems) {
    const h = wi.descLines.length * lineH;
    if (curChunk.length > 0 && curH + h > MAX_ITEM_AREA_H) {
      itemChunks.push(curChunk);
      curChunk = [wi];
      curH = h;
    } else {
      curChunk.push(wi);
      curH += h;
    }
  }
  if (curChunk.length) itemChunks.push(curChunk);

  const displayInvNo = (settings.prefix || '') + bill.billNo;
  const totalPages = itemChunks.length;

  return itemChunks.map((chunkItems, pageIdx) => {
    const isLast = pageIdx === totalPages - 1;
    const fills: DrawCmd[] = [];
    const shapes: DrawCmd[] = [];
    const texts: DrawCmd[] = [];

    const fillRect = (x: number, y: number, w: number, h: number, color: string) =>
      fills.push({ type: 'fillRect', x, y, w, h, color });
    const rect = (x: number, y: number, w: number, h: number, lw = 0.375) =>
      shapes.push({ type: 'rect', x, y, w, h, lw });
    const line = (x1: number, y1: number, x2: number, y2: number, lw = 0.375) =>
      shapes.push({ type: 'line', x1, y1, x2, y2, lw });
    const text = (
      x: number,
      y: number,
      str: string,
      size = 7.92,
      bold = false,
      align: 'left' | 'right' | 'center' = 'left',
      underline = false,
      italic = false
    ) => texts.push({ type: 'text', x, y, str: String(str ?? ''), size, bold, align, underline, italic });

    const chunkHeight = chunkItems.reduce((acc, it) => acc + it.descLines.length * lineH, 0);
    const lastItemBottom = GT_BODY_TOP + chunkHeight;
    const subY = Math.max(351.25, Math.min(368.0, lastItemBottom + 12.95));
    const sgstY = Math.min(379.5, subY + 14.75);
    const cgstY = sgstY + lineH;

    if (shadeHdrTot) {
      fillRect(L + 0.25, GT_TOP + 0.25, W - 0.5, GT_HDR_H - 0.25, GREY_HDR);
      fillRect(L + 0.25, GT_TOT_Y + 0.25, W - 0.5, GT_BOT - GT_TOT_Y - 0.5, GREY_HDR);
      if (isLast) {
        fillRect(423.75, 425.15, R - 424.0, 18.0, GREY_HDR);
        fillRect(423.75, 452.9, R - 424.0, 9.2, GREY_HDR);
      }
    }

    if (shadeZebra) {
      let fy = GT_BODY_TOP;
      chunkItems.forEach((it, idx) => {
        const rh = it.descLines.length * lineH;
        if (idx % 2 === 0) {
          fillRect(L + 0.25, fy, W - 0.5, rh, GREY_TALLY);
        }
        fy += rh;
      });
      if (isLast) {
        // Subtotal (6,562.00) row and CGST row shaded across full width, SGST stays white
        fillRect(L + 0.25, subY - 7.21, W - 0.5, 9.12, GREY_TALLY);
        fillRect(L + 0.25, cgstY - 7.21, W - 0.5, lineH, GREY_TALLY);
      }
    } else if (shadeSgstOnly && isLast) {
      fillRect(L + 0.25, sgstY - 7.21, W - 0.5, lineH, GREY_TALLY);
    }

    text(
      (L + R) / 2,
      39.84,
      'Tax Invoice' + (totalPages > 1 ? ` (Page ${pageIdx + 1} of ${totalPages})` : ''),
      9.96,
      true,
      'center'
    );

    const H_TOP = 53.3;
    const H_BOT = 256.1;
    rect(L, H_TOP, W, H_BOT - H_TOP, 0.375);
    line(MID, H_TOP, MID, H_BOT, 0.375);
    const C1_BOT = 109.7;
    const C2_BOT = 182.9;
    line(L, C1_BOT, MID, C1_BOT, 0.375);
    line(L, C2_BOT, MID, C2_BOT, 0.375);

    let cy = H_TOP + 10.32;
    text(L + 2.88, cy, settings.name || 'Rahul Enterprises', 7.92, true);
    cy += 9.34;
    if (settings.tagline) {
      text(L + 2.88, cy, settings.tagline, 7.92, false);
      cy += 9.12;
    }
    if (settings.addr1) {
      text(L + 2.88, cy, settings.addr1, 7.92, false);
      cy += 9.12;
    }
    if (settings.addr2) {
      text(L + 2.88, cy, settings.addr2, 7.92, false);
      cy += 9.12;
    }
    text(
      L + 2.88,
      cy,
      `State Name : ${settings.state}${settings.code ? ', Code : ' + settings.code : ''}`,
      7.92,
      false
    );
    cy += 9.12;
    if (settings.gstin && cy < C1_BOT - 2) {
      text(L + 2.88, cy, `GSTIN/UIN : ${settings.gstin}`, 7.92, false);
    }

    text(L + 2.88, C1_BOT + 8.14, 'Consignee (Ship to)', 9.0, false);
    text(L + 2.88, C1_BOT + 20.5, bill.customer || 'Cash', 7.92, true);
    text(L + 2.88, C1_BOT + 38.98, 'State Name', 7.92, false);
    text(
      L + 118,
      C1_BOT + 38.98,
      `: ${settings.state}${settings.code ? ', Code : ' + settings.code : ''}`,
      7.92,
      false
    );

    text(L + 2.88, C2_BOT + 8.14, 'Buyer (Bill to)', 9.0, false);
    text(L + 2.88, C2_BOT + 20.5, bill.customer || 'Cash', 7.92, true);
    if (bill.place) text(L + 2.88, C2_BOT + 29.86, bill.place, 7.92, false);
    text(L + 2.88, C2_BOT + 38.98, 'State Name', 7.92, false);
    text(
      L + 118,
      C2_BOT + 38.98,
      `: ${settings.state}${settings.code ? ', Code : ' + settings.code : ''}`,
      7.92,
      false
    );

    const rh = 18.84;
    for (let i = 1; i <= 6; i++) line(MID, H_TOP + i * rh, R, H_TOP + i * rh, 0.375);
    line(RMID, H_TOP, RMID, H_TOP + 6 * rh, 0.375);
    text(MID + 2.99, H_TOP + 7.3, 'Invoice No.', 7.92, false);
    text(MID + 2.99, H_TOP + 16.66, displayInvNo, 7.92, true);
    text(RMID + 2.91, H_TOP + 7.3, 'Dated', 7.92, false);
    text(RMID + 2.91, H_TOP + 16.66, bill.dateDisplay, 7.92, true);
    text(MID + 2.99, H_TOP + rh + 7.3, 'Delivery Note', 7.92, false);
    text(RMID + 2.91, H_TOP + rh + 7.3, 'Mode/Terms of Payment', 7.92, false);
    if (settings.payTerms) text(RMID + 2.91, H_TOP + rh + 16.66, settings.payTerms, 7.92, true);
    text(MID + 2.99, H_TOP + 2 * rh + 7.3, 'Reference No. & Date.', 7.92, false);
    text(RMID + 2.91, H_TOP + 2 * rh + 7.3, 'Other References', 7.92, false);
    text(MID + 2.99, H_TOP + 3 * rh + 7.3, "Buyer's Order No.", 7.92, false);
    text(RMID + 2.91, H_TOP + 3 * rh + 7.3, 'Dated', 7.92, false);
    text(MID + 2.99, H_TOP + 4 * rh + 7.3, 'Dispatch Doc No.', 7.92, false);
    text(RMID + 2.91, H_TOP + 4 * rh + 7.3, 'Delivery Note Date', 7.92, false);
    text(MID + 2.99, H_TOP + 5 * rh + 7.3, 'Dispatched through', 7.92, false);
    text(RMID + 2.91, H_TOP + 5 * rh + 7.3, 'Destination', 7.92, false);
    if (settings.showDest && bill.place) text(RMID + 2.91, H_TOP + 5 * rh + 16.66, bill.place, 7.92, false);
    text(MID + 2.99, H_TOP + 6 * rh + 7.3, 'Terms of Delivery', 7.92, false);
    if (settings.delTerms) text(MID + 2.99, H_TOP + 6 * rh + 16.66, settings.delTerms, 7.92, false);

    rect(L, GT_TOP, W, GT_BOT - GT_TOP, 0.375);
    line(L, GT_TOP + GT_HDR_H, R, GT_TOP + GT_HDR_H, 0.375);
    line(L, GT_TOT_Y, R, GT_TOT_Y, 0.375);
    line(cols[7], GT_TOP + 9.48, cols[11], GT_TOP + 9.48, 0.375);
    for (let i = 1; i < cols.length - 1; i++) {
      const topY = i === 8 || i === 10 ? GT_TOP + 9.48 : GT_TOP;
      line(cols[i], topY, cols[i], GT_BOT, 0.375);
    }

    const hy1 = GT_TOP + 7.57;
    const hy2 = GT_TOP + 16.8;
    text((cols[0] + cols[1]) / 2, hy1, 'Sl', 7.92, false, 'center');
    text((cols[0] + cols[1]) / 2, hy2, 'No.', 7.92, false, 'center');
    text((cols[1] + cols[2]) / 2, hy1, 'Description of Goods', 7.92, false, 'center');
    text((cols[2] + cols[3]) / 2, hy1, 'Quantity', 7.92, false, 'center');
    text((cols[3] + cols[4]) / 2, hy1, 'Rate', 7.92, false, 'center');
    text((cols[4] + cols[5]) / 2, hy1, 'per', 7.92, false, 'center');
    text((cols[5] + cols[6]) / 2, hy1, 'Amount', 7.92, false, 'center');
    text((cols[6] + cols[7]) / 2, hy1, 'Taxable', 7.92, false, 'center');
    text((cols[6] + cols[7]) / 2, hy2, 'Value', 7.92, false, 'center');
    text((cols[7] + cols[9]) / 2, hy1, 'CGST', 7.92, false, 'center');
    text((cols[7] + cols[8]) / 2, hy2, 'Rate', 7.92, false, 'center');
    text((cols[8] + cols[9]) / 2, hy2, 'Amount', 7.92, false, 'center');
    text((cols[9] + cols[11]) / 2, hy1, 'SGST/UTGST', 7.92, false, 'center');
    text((cols[9] + cols[10]) / 2, hy2, 'Rate', 7.92, false, 'center');
    text((cols[10] + cols[11]) / 2, hy2, 'Amount', 7.92, false, 'center');
    text((cols[11] + cols[12]) / 2, hy1, 'Total', 7.92, false, 'center');
    text((cols[11] + cols[12]) / 2, hy2, 'Amount', 7.92, false, 'center');

    let iy = GT_BODY_TOP + 7.2;
    for (const it of chunkItems) {
      text(cols[1] - 2.3, iy, String(it.sl), 7.92, false, 'right');
      for (let li = 0; li < it.descLines.length; li++) {
        text(cols[1] + 2.88, iy + 0.24 + li * lineH, it.descLines[li], 7.92, true, 'left');
      }
      text(cols[3] - 2.67, iy + 0.24, formatQtyNum(it.qty) + (it.unit ? ' ' + it.unit : ''), 7.92, true, 'right');
      text(cols[4] - 2.6, iy, formatINR(it.rate), 7.92, false, 'right');
      text((cols[4] + cols[5]) / 2, iy, it.unit, 7.92, false, 'center');
      text(cols[6] - 2.55, iy + 0.24, formatINR(it.taxable), 7.92, true, 'right');
      text(cols[7] - 2.6, iy, formatINR(it.taxable), 7.92, false, 'right');
      text((cols[7] + cols[8]) / 2, iy, it.cgstRate, 7.92, false, 'center');
      text(cols[9] - 2.6, iy, formatINR(it.cgst), 7.92, false, 'right');
      text((cols[9] + cols[10]) / 2, iy, it.sgstRate, 7.92, false, 'center');
      text(cols[11] - 2.6, iy, formatINR(it.sgst), 7.92, false, 'right');
      text(cols[12] - 2.67, iy, formatINR(it.total), 7.92, false, 'right');
      iy += it.descLines.length * lineH;
    }

    if (!isLast) {
      text(cols[2] - 4, GT_TOT_Y + 7.29, 'Continued on next page...', 7.92, false, 'right', false, true);
      text((L + R) / 2, 591.85, 'This is a Computer Generated Invoice', 7.92, false, 'center');
      return [...fills, ...shapes, ...texts];
    }

    line(cols[5] + 2.74, subY - 7.33, cols[6] - 2.4, subY - 7.33, 0.375);
    text(cols[6] - 2.6, subY, formatINR(bill.totalTaxable), 7.92, false, 'right');
    text(cols[2] - 3.8, sgstY, 'SGST', 7.92, true, 'right', false, true);
    text(cols[6] - 2.6, sgstY + 0.24, formatINR(bill.totalSgst), 7.92, true, 'right');
    text(cols[2] - 3.8, cgstY, 'CGST', 7.92, true, 'right', false, true);
    text(cols[6] - 2.6, cgstY + 0.24, formatINR(bill.totalCgst), 7.92, true, 'right');

    const totY = GT_TOT_Y + 7.29;
    text(cols[2] - 3.8, totY, 'Total', 7.92, false, 'right');
    const grandStr = formatINR(bill.grandTotal);
    const totFont = textWidth(grandStr, 9.0, true) > 38 ? 7.6 : 9.0;
    const grandW = textWidth(grandStr, totFont, true);
    texts.push({ type: 'rupee', x: cols[6] - 2.6 - grandW - 7.6, y: totY + 1.19, size: totFont });
    text(cols[6] - 2.6, totY + 1.19, grandStr, totFont, true, 'right');
    text(cols[7] - 2.6, totY, formatINR(bill.totalTaxable), 7.92, false, 'right');
    text(cols[9] - 2.6, totY, formatINR(bill.totalCgst), 7.92, false, 'right');
    text(cols[11] - 2.6, totY, formatINR(bill.totalSgst), 7.92, false, 'right');

    const WRD_TOP = GT_BOT;
    const WRD_BOT = 424.92;
    rect(L, WRD_TOP, W, WRD_BOT - WRD_TOP, 0.375);
    text(L + 2.88, WRD_TOP + 10.06, 'Amount Chargeable (in words)', 7.92, false);
    const amtWordsLines = wrapText(amountInWords(bill.grandTotal), R - 44 - (L + 110.28), 7.92, true);
    if (amtWordsLines.length > 1) {
      text(L + 110.28, WRD_TOP + 6.8, amtWordsLines[0], 7.4, true);
      text(L + 110.28, WRD_TOP + 13.8, amtWordsLines[1], 7.4, true);
    } else {
      text(L + 110.28, WRD_TOP + 10.31, amtWordsLines[0], 7.92, true);
    }
    text(R - 2.88, WRD_TOP + 10.06, 'E. & O.E', 7.92, false, 'right');

    const BOT_Y = WRD_BOT;
    const BOT_END = 578.88;
    rect(L, BOT_Y, W, BOT_END - BOT_Y, 0.375);

    const TX_L = 423.48;
    const TX_TOP = BOT_Y;
    const TX_ROW_Y = TX_TOP + 18.48;
    const TX_TOT_Y = TX_ROW_Y + 9.24;
    const TX_BOT = 462.36;
    const tCols = [TX_L, 479.64, 513.48, 569.64, 603.48, 659.88, R];
    rect(TX_L, TX_TOP, R - TX_L, TX_BOT - TX_TOP, 0.375);
    line(TX_L, TX_ROW_Y, R, TX_ROW_Y, 0.375);
    line(TX_L, TX_TOT_Y, R, TX_TOT_Y, 0.375);
    line(L, TX_BOT, R, TX_BOT, 0.375);
    line(tCols[1], TX_TOP + 9.24, tCols[5], TX_TOP + 9.24, 0.375);
    for (let i = 1; i < tCols.length - 1; i++) {
      const ty = i === 2 || i === 4 ? TX_TOP + 9.24 : TX_TOP;
      line(tCols[i], ty, tCols[i], TX_BOT, 0.375);
    }

    text((tCols[0] + tCols[1]) / 2, TX_TOP + 7.33, 'Taxable', 7.92, false, 'center');
    text((tCols[0] + tCols[1]) / 2, TX_TOP + 16.56, 'Value', 7.92, false, 'center');
    text((tCols[1] + tCols[3]) / 2, TX_TOP + 7.33, 'CGST', 7.92, false, 'center');
    text((tCols[1] + tCols[2]) / 2, TX_TOP + 16.56, 'Rate', 7.92, false, 'center');
    text((tCols[2] + tCols[3]) / 2, TX_TOP + 16.56, 'Amount', 7.92, false, 'center');
    text((tCols[3] + tCols[5]) / 2, TX_TOP + 7.33, 'SGST/UTGST', 7.92, false, 'center');
    text((tCols[3] + tCols[4]) / 2, TX_TOP + 16.56, 'Rate', 7.92, false, 'center');
    text((tCols[4] + tCols[5]) / 2, TX_TOP + 16.56, 'Amount', 7.92, false, 'center');
    text((tCols[5] + tCols[6]) / 2, TX_TOP + 7.33, 'Total', 7.92, false, 'center');
    text((tCols[5] + tCols[6]) / 2, TX_TOP + 16.56, 'Tax Amount', 7.92, false, 'center');

    const totalTax = round2(bill.totalCgst + bill.totalSgst);
    text(tCols[1] - 2.6, TX_ROW_Y + 7.33, formatINR(bill.totalTaxable), 7.92, false, 'right');
    text((tCols[1] + tCols[2]) / 2, TX_ROW_Y + 7.33, '9%', 7.92, false, 'center');
    text(tCols[3] - 2.6, TX_ROW_Y + 7.33, formatINR(bill.totalCgst), 7.92, false, 'right');
    text((tCols[3] + tCols[4]) / 2, TX_ROW_Y + 7.33, '9%', 7.92, false, 'center');
    text(tCols[5] - 2.6, TX_ROW_Y + 7.33, formatINR(bill.totalSgst), 7.92, false, 'right');
    text(tCols[6] - 2.6, TX_ROW_Y + 7.33, formatINR(totalTax), 7.92, false, 'right');

    text(TX_L - 2.4, TX_TOT_Y + 7.57, 'Total:', 7.92, true, 'right');
    text(tCols[1] - 2.6, TX_TOT_Y + 7.57, formatINR(bill.totalTaxable), 7.92, true, 'right');
    text(tCols[3] - 2.6, TX_TOT_Y + 7.57, formatINR(bill.totalCgst), 7.92, true, 'right');
    text(tCols[5] - 2.6, TX_TOT_Y + 7.57, formatINR(bill.totalSgst), 7.92, true, 'right');
    text(tCols[6] - 2.6, TX_TOT_Y + 7.57, formatINR(totalTax), 7.92, true, 'right');

    text(L + 2.88, 475.33, 'Tax Amount (in words)  :', 7.92, false);
    const taxWordsLines = wrapText(amountInWords(totalTax), R - 10 - (L + 89.64), 7.92, true);
    text(L + 89.64, 475.57, taxWordsLines[0], 7.92, true);
    if (taxWordsLines[1]) text(L + 89.64, 484.8, taxWordsLines[1], 7.92, true);

    const SIG_TOP = 536.4;
    const SIG_X = 378.0;
    text(L + 2.88, 543.49, 'Declaration', 7.92, false, 'left', true);
    const declLines = wrapText(settings.decl, SIG_X - L - 12, 7.92, false);
    let dy = 552.73;
    for (const dl of declLines.slice(0, 3)) {
      text(L + 2.88, dy, dl, 7.92, false, 'left');
      dy += 9.12;
    }

    rect(SIG_X, SIG_TOP, R - SIG_X, BOT_END - SIG_TOP, 0.375);
    text(R - 2.88, SIG_TOP + 7.57, settings.forLine || 'for ' + settings.name, 7.92, true, 'right');
    text(R - 2.88, BOT_END - 1.91, settings.signLine || 'Authorised Signatory', 7.92, false, 'right');

    text((L + R) / 2, 591.85, 'This is a Computer Generated Invoice', 7.92, false, 'center');
    return [...fills, ...shapes, ...texts];
  });
}

export function getPaperTransform(paperKey: PaperSizeId) {
  const p = PAPER_SIZES[paperKey] || PAPER_SIZES.letter_land;
  const sx = p.w / MASTER_W;
  const sy = p.h / MASTER_H;
  const scale = Math.min(sx, sy);
  const dx = (p.w - MASTER_W * scale) / 2;
  const dy = (p.h - MASTER_H * scale) / 2;
  return { pw: p.w, ph: p.h, scale, dx, dy };
}

function escPdf(s: string): string {
  const bs = String.fromCharCode(92);
  return sanitizeWinAnsi(s).split(bs).join(bs + bs).split('(').join(bs + '(').split(')').join(bs + ')');
}

function hexToPdfRgb(hex: string): string {
  const h = hex.replace('#', '');
  return [
    (parseInt(h.slice(0, 2), 16) / 255).toFixed(3),
    (parseInt(h.slice(2, 4), 16) / 255).toFixed(3),
    (parseInt(h.slice(4, 6), 16) / 255).toFixed(3),
  ].join(' ');
}

function renderPageStream(cmds: DrawCmd[], tf: ReturnType<typeof getPaperTransform>): string {
  const out = [
    `q ${tf.scale.toFixed(5)} 0 0 ${tf.scale.toFixed(5)} ${tf.dx.toFixed(2)} ${tf.dy.toFixed(2)} cm`,
    '0 0 0 RG 0 0 0 rg 1 J 1 j',
  ];
  for (const c of cmds) {
    if (c.type === 'fillRect') {
      const py = MASTER_H - c.y - c.h;
      out.push(`${hexToPdfRgb(c.color)} rg ${c.x.toFixed(2)} ${py.toFixed(2)} ${c.w.toFixed(2)} ${c.h.toFixed(2)} re f 0 0 0 rg`);
    } else if (c.type === 'rect') {
      const py = MASTER_H - c.y - c.h;
      out.push(`${c.lw.toFixed(3)} w ${c.x.toFixed(2)} ${py.toFixed(2)} ${c.w.toFixed(2)} ${c.h.toFixed(2)} re S`);
    } else if (c.type === 'line') {
      const py1 = MASTER_H - c.y1;
      const py2 = MASTER_H - c.y2;
      out.push(`${c.lw.toFixed(3)} w ${c.x1.toFixed(2)} ${py1.toFixed(2)} m ${c.x2.toFixed(2)} ${py2.toFixed(2)} l S`);
    } else if (c.type === 'rupee') {
      const bx = c.x;
      const by = MASTER_H - c.y;
      const s = c.size;
      const t1 = by + s * 0.7;
      const t2 = by + s * 0.48;
      const midY = by + s * 0.27;
      const rw = s * 0.54;
      out.push(`0.85 w ${bx.toFixed(2)} ${t1.toFixed(2)} m ${(bx + rw).toFixed(2)} ${t1.toFixed(2)} l S`);
      out.push(`${bx.toFixed(2)} ${t2.toFixed(2)} m ${(bx + rw).toFixed(2)} ${t2.toFixed(2)} l S`);
      out.push(
        `${(bx + rw * 0.18).toFixed(2)} ${t1.toFixed(2)} m ${(bx + rw * 0.8).toFixed(2)} ${t1.toFixed(2)} ${(bx + rw * 0.8).toFixed(2)} ${midY.toFixed(2)} ${(bx + rw * 0.12).toFixed(2)} ${midY.toFixed(2)} c S`
      );
      out.push(`${(bx + rw * 0.12).toFixed(2)} ${midY.toFixed(2)} m ${(bx + rw * 0.76).toFixed(2)} ${by.toFixed(2)} l S`);
    } else if (c.type === 'text') {
      const safe = sanitizeWinAnsi(c.str);
      if (!safe) continue;
      const w = textWidth(safe, c.size, c.bold);
      let tx = c.x;
      if (c.align === 'right') tx -= w;
      else if (c.align === 'center') tx -= w / 2;
      const ty = MASTER_H - c.y;
      const font = c.bold && c.italic ? '/F3' : c.bold ? '/F2' : '/F1';
      out.push(`BT ${font} ${c.size.toFixed(2)} Tf ${tx.toFixed(2)} ${ty.toFixed(2)} Td (${escPdf(safe)}) Tj ET`);
      if (c.underline) {
        out.push(`0.375 w ${tx.toFixed(2)} ${(ty - 1.9).toFixed(2)} m ${(tx + w).toFixed(2)} ${(ty - 1.9).toFixed(2)} l S`);
      }
    }
  }
  out.push('Q');
  return out.join('\n');
}

export function generateBillPdfBytes(bill: InvoiceBill, settings: InvoiceSettings): Uint8Array {
  const tf = getPaperTransform(settings.paper);
  const pages = buildInvoicePages(bill, settings);
  const enc = new TextEncoder();
  const LF = '\n';
  const pageIds: number[] = [];
  const objs = [
    '',
    '',
    '',
    `3 0 obj${LF}<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>${LF}endobj${LF}`,
    `4 0 obj${LF}<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>${LF}endobj${LF}`,
    `5 0 obj${LF}<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique /Encoding /WinAnsiEncoding >>${LF}endobj${LF}`,
  ];
  let nextId = 6;
  for (const cmds of pages) {
    const pId = nextId++;
    const cId = nextId++;
    pageIds.push(pId);
    const streamStr = renderPageStream(cmds, tf);
    const streamLen = enc.encode(streamStr).length;
    objs.push(
      `${pId} 0 obj${LF}<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${tf.pw.toFixed(2)} ${tf.ph.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${cId} 0 R >>${LF}endobj${LF}`
    );
    objs.push(`${cId} 0 obj${LF}<< /Length ${streamLen} >>${LF}stream${LF}${streamStr}${LF}endstream${LF}endobj${LF}`);
  }
  objs[1] = `1 0 obj${LF}<< /Type /Catalog /Pages 2 0 R >>${LF}endobj${LF}`;
  objs[2] = `2 0 obj${LF}<< /Type /Pages /Kids [${pageIds.map((id) => id + ' 0 R').join(' ')}] /Count ${pageIds.length} >>${LF}endobj${LF}`;

  let pdf = `%PDF-1.4${LF}`;
  const offsets = [0];
  for (let i = 1; i < objs.length; i++) {
    offsets.push(enc.encode(pdf).length);
    pdf += objs[i];
  }
  const xrefPos = enc.encode(pdf).length;
  pdf += `xref${LF}0 ${objs.length}${LF}0000000000 65535 f ${LF}`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ` 00000 n ${LF}`;
  }
  pdf += `trailer${LF}<< /Size ${objs.length} /Root 1 0 R >>${LF}startxref${LF}${xrefPos}${LF}%%EOF`;
  return enc.encode(pdf);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipBlob(fileEntries: Array<{ name: string; bytes: Uint8Array }>): Blob {
  const enc = new TextEncoder();
  const parts: BlobPart[] = [];
  const cdParts: BlobPart[] = [];
  let offset = 0;
  for (const f of fileEntries) {
    const nameBytes = enc.encode(f.name);
    const data = new Uint8Array(f.bytes.length);
    data.set(f.bytes);
    const crc = crc32(data);
    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lfh.set(nameBytes, 30);
    parts.push(lfh, data);

    const cdh = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdh.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cdh.set(nameBytes, 46);
    cdParts.push(cdh);
    offset += lfh.length + data.length;
  }
  let cdSize = 0;
  for (const c of cdParts) cdSize += (c as Uint8Array).length;
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, fileEntries.length, true);
  ev.setUint16(10, fileEntries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...parts, ...cdParts, eocd], { type: 'application/zip' });
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try {
      document.body.removeChild(a);
    } catch {
      // Ignore cleanup error
    }
    URL.revokeObjectURL(url);
  }, 60000);
}
