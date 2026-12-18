export type ThemeId = 'navy' | 'emerald' | 'cobalt' | 'dark';
export type PaperSizeId = 'letter_land' | 'a4_land' | 'a4_port' | 'letter_port';
export type ShadeModeId = 'sgst_only' | 'rows_sgst' | 'all_tint' | 'none';
export type ZipFilterMode = 'all' | 'filtered' | 'billRange' | 'dateRange';

export interface InvoiceItem {
  sl: number;
  desc: string;
  qty: number;
  unit: string;
  rate: number;
  taxable: number;
  cgstRate: string;
  cgst: number;
  sgstRate: string;
  sgst: number;
  total: number;
}

export interface InvoiceBill {
  billNo: string;
  billNum: number;
  dateDisplay: string;
  dateIso: string;
  customer: string;
  place: string;
  items: InvoiceItem[];
  totalTaxable: number;
  totalCgst: number;
  totalSgst: number;
  grandTotal: number;
}

export interface InvoiceSettings {
  name: string;
  tagline: string;
  addr1: string;
  addr2: string;
  state: string;
  code: string;
  gstin: string;
  prefix: string;
  payTerms: string;
  delTerms: string;
  showDest: boolean;
  decl: string;
  forLine: string;
  signLine: string;
  theme: ThemeId;
  paper: PaperSizeId;
  shade: ShadeModeId;
}

export interface SummaryRow {
  customer: string;
  place: string;
  bills: number;
  taxable: number;
  gst: number;
  net: number;
}

export const SETTINGS_STORAGE_KEY = 'rahul_tally_studio_settings_v2';
const LEGACY_SETTINGS_KEY = 'rahul_tally_studio_settings_v1';

export const DEFAULT_SETTINGS: InvoiceSettings = {
  name: 'Rahul Enterprises',
  tagline: 'Plumbing & Sanitary Goods',
  addr1: 'Near Railway Station',
  addr2: 'Tata Jamshedpur',
  state: 'Jharkhand',
  code: '20',
  gstin: '',
  prefix: '',
  payTerms: '',
  delTerms: '',
  showDest: false,
  decl: 'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.',
  forLine: 'for Rahul Enterprises',
  signLine: 'Authorised Signatory',
  theme: 'navy',
  paper: 'letter_land',
  shade: 'rows_sgst',
};

export function loadSavedSettings(): InvoiceSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
    const legacy = localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (legacy) {
      const parsedLegacy = JSON.parse(legacy) as Partial<InvoiceSettings>;
      return { ...DEFAULT_SETTINGS, ...parsedLegacy, shade: 'rows_sgst' };
    }
  } catch {
    // Ignore storage read error
  }
  return DEFAULT_SETTINGS;
}

export function round2(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function formatIndianInt(intStr: string): string {
  if (intStr.length <= 3) return intStr;
  let head = intStr.slice(0, -3);
  const tail = intStr.slice(-3);
  let res = '';
  while (head.length > 2) {
    res = ',' + head.slice(-2) + res;
    head = head.slice(0, -2);
  }
  return head + res + ',' + tail;
}

export function formatINR(val: number): string {
  const num = round2(Number(val) || 0);
  const parts = Math.abs(num).toFixed(2).split('.');
  return (num < 0 ? '-' : '') + formatIndianInt(parts[0]) + '.' + parts[1];
}

export function formatQtyNum(val: number): string {
  const n = Number(val) || 0;
  if (Math.abs(n - Math.round(n)) < 1e-6) {
    return formatIndianInt(String(Math.round(n)));
  }
  return n.toFixed(2);
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitWords(n: number): string {
  return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
}

function intToIndianWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  const hundred = Math.floor(n / 100);
  n %= 100;
  if (crore) parts.push(intToIndianWords(crore) + ' Crore');
  if (lakh) parts.push(twoDigitWords(lakh) + ' Lakh');
  if (thousand) parts.push(twoDigitWords(thousand) + ' Thousand');
  if (hundred) parts.push(ONES[hundred] + ' Hundred');
  if (n) parts.push(twoDigitWords(n));
  return parts.join(' ');
}

export function amountInWords(amount: number): string {
  const val = round2(Math.abs(Number(amount) || 0));
  const rupees = Math.floor(val);
  const paise = Math.round((val - rupees) * 100);
  let out = 'INR ' + intToIndianWords(rupees);
  if (paise > 0) out += ' and ' + twoDigitWords(paise) + ' paise';
  return out + ' Only';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseExcelDate(raw: unknown): { display: string; iso: string } {
  if (raw === null || raw === undefined || raw === '') return { display: '', iso: '' };
  if (typeof raw === 'number' && !isNaN(raw)) {
    const utc = new Date(Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000);
    const d = utc.getUTCDate();
    const m = utc.getUTCMonth();
    const y = utc.getUTCFullYear();
    return {
      display: `${d}-${MONTHS[m]}-${String(y).slice(-2)}`,
      iso: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    };
  }
  const s = String(raw).trim();
  const m1 = s.match(/^([0-9]{1,2})[-\/ ]([A-Za-z]{3,})[-\/ ]([0-9]{2,4})$/);
  if (m1) {
    const d = parseInt(m1[1], 10);
    const mi = MONTHS.findIndex((x) => x.toLowerCase() === m1[2].slice(0, 3).toLowerCase());
    let y = parseInt(m1[3], 10);
    if (y < 100) y += 2000;
    if (mi >= 0) {
      return {
        display: `${d}-${MONTHS[mi]}-${String(y).slice(-2)}`,
        iso: `${y}-${String(mi + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      };
    }
  }
  const m2 = s.match(/^([0-9]{4})[-\/]([0-9]{1,2})[-\/]([0-9]{1,2})$/);
  if (m2) {
    const y = parseInt(m2[1], 10);
    const mi = parseInt(m2[2], 10) - 1;
    const d = parseInt(m2[3], 10);
    return {
      display: `${d}-${MONTHS[mi] || 'Jan'}-${String(y).slice(-2)}`,
      iso: `${y}-${String(mi + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    };
  }
  const m3 = s.match(/^([0-9]{1,2})[-\/]([0-9]{1,2})[-\/]([0-9]{2,4})$/);
  if (m3) {
    const d = parseInt(m3[1], 10);
    const mi = parseInt(m3[2], 10) - 1;
    let y = parseInt(m3[3], 10);
    if (y < 100) y += 2000;
    return {
      display: `${d}-${MONTHS[mi] || 'Jan'}-${String(y).slice(-2)}`,
      iso: `${y}-${String(mi + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    };
  }
  return { display: s, iso: '' };
}

interface ZipEntry {
  method: number;
  compBytes: Uint8Array;
}

async function readZipEntries(arrayBuffer: ArrayBuffer): Promise<Record<string, ZipEntry>> {
  const u8 = new Uint8Array(arrayBuffer);
  const dv = new DataView(arrayBuffer);
  let eocdOffset = -1;
  const minSearch = Math.max(0, u8.length - 65558);
  for (let i = u8.length - 22; i >= minSearch; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Invalid .xlsx file (ZIP signature not found).');
  const cdSize = dv.getUint32(eocdOffset + 12, true);
  const cdOffset = dv.getUint32(eocdOffset + 16, true);
  const totalEntries = dv.getUint16(eocdOffset + 10, true);
  const dec = new TextDecoder('utf-8');
  const files: Record<string, ZipEntry> = {};
  let ptr = cdOffset;
  for (let i = 0; i < totalEntries && ptr < cdOffset + cdSize; i++) {
    if (dv.getUint32(ptr, true) !== 0x02014b50) break;
    const method = dv.getUint16(ptr + 10, true);
    const compSize = dv.getUint32(ptr + 20, true);
    const fnLen = dv.getUint16(ptr + 28, true);
    const exLen = dv.getUint16(ptr + 30, true);
    const cmLen = dv.getUint16(ptr + 32, true);
    const localOffset = dv.getUint32(ptr + 42, true);
    const name = dec.decode(u8.subarray(ptr + 46, ptr + 46 + fnLen));
    ptr += 46 + fnLen + exLen + cmLen;
    if (name.endsWith('/') || dv.getUint32(localOffset, true) !== 0x04034b50) continue;
    const lFnLen = dv.getUint16(localOffset + 26, true);
    const lExLen = dv.getUint16(localOffset + 28, true);
    files[name] = {
      method,
      compBytes: u8.subarray(
        localOffset + 30 + lFnLen + lExLen,
        localOffset + 30 + lFnLen + lExLen + compSize
      ),
    };
  }
  return files;
}

async function extractZipText(entry: ZipEntry | undefined): Promise<string | null> {
  if (!entry) return null;
  let outBytes: Uint8Array;
  if (entry.method === 0) {
    outBytes = entry.compBytes;
  } else if (entry.method === 8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Please use a modern Chrome or Edge browser for .xlsx decompression.');
    }
    const copy = new Uint8Array(entry.compBytes.length);
    copy.set(entry.compBytes);
    const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    outBytes = new Uint8Array(await new Response(stream).arrayBuffer());
  } else {
    throw new Error('Unsupported compression method: ' + entry.method);
  }
  return new TextDecoder('utf-8').decode(outBytes);
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

type CellValue = string | number;

export async function parseXlsxFile(arrayBuffer: ArrayBuffer): Promise<CellValue[][]> {
  const entries = await readZipEntries(arrayBuffer);
  const parser = new DOMParser();
  const sharedStrings: string[] = [];
  if (entries['xl/sharedStrings.xml']) {
    const xmlStr = await extractZipText(entries['xl/sharedStrings.xml']);
    if (xmlStr) {
      const doc = parser.parseFromString(xmlStr, 'application/xml');
      const sis = doc.getElementsByTagName('si');
      for (let i = 0; i < sis.length; i++) {
        let text = '';
        const ch = sis[i].children;
        for (let j = 0; j < ch.length; j++) {
          if (ch[j].localName === 't') text += ch[j].textContent || '';
          else if (ch[j].localName === 'r') {
            const rch = ch[j].children;
            for (let k = 0; k < rch.length; k++) {
              if (rch[k].localName === 't') text += rch[k].textContent || '';
            }
          }
        }
        sharedStrings.push(text);
      }
    }
  }

  let targetSheetPath = 'xl/worksheets/sheet1.xml';
  if (entries['xl/workbook.xml'] && entries['xl/_rels/workbook.xml.rels']) {
    const wbStr = await extractZipText(entries['xl/workbook.xml']);
    const relStr = await extractZipText(entries['xl/_rels/workbook.xml.rels']);
    if (wbStr && relStr) {
      const wbDoc = parser.parseFromString(wbStr, 'application/xml');
      const relDoc = parser.parseFromString(relStr, 'application/xml');
      const relMap: Record<string, string> = {};
      const rels = relDoc.getElementsByTagName('Relationship');
      for (let i = 0; i < rels.length; i++) {
        const id = rels[i].getAttribute('Id');
        const tgt = rels[i].getAttribute('Target');
        if (id && tgt) relMap[id] = tgt;
      }
      const sheets = wbDoc.getElementsByTagName('sheet');
      let chosenRid: string | null = null;
      for (let i = 0; i < sheets.length; i++) {
        const name = (sheets[i].getAttribute('name') || '').trim().toLowerCase();
        const rid =
          sheets[i].getAttribute('r:id') ||
          sheets[i].getAttributeNS(
            'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
            'id'
          );
        if (i === 0 && !chosenRid) chosenRid = rid;
        if (name === 'sales data' || name.includes('sales')) {
          chosenRid = rid;
          break;
        }
      }
      if (chosenRid && relMap[chosenRid]) {
        let tgt = relMap[chosenRid].replace(/^\/+/, '');
        if (!tgt.startsWith('xl/')) tgt = 'xl/' + tgt;
        if (entries[tgt]) targetSheetPath = tgt;
      }
    }
  }

  if (!entries[targetSheetPath]) {
    const first = Object.keys(entries).find((k) => k.toLowerCase().includes('xl/worksheets/sheet'));
    if (!first) throw new Error('No Excel worksheet found inside .xlsx.');
    targetSheetPath = first;
  }

  const sheetStr = await extractZipText(entries[targetSheetPath]);
  if (!sheetStr) throw new Error('Worksheet XML is empty.');
  const sheetDoc = parser.parseFromString(sheetStr, 'application/xml');
  const rowNodes = sheetDoc.getElementsByTagName('row');
  const rows: CellValue[][] = [];
  for (let r = 0; r < rowNodes.length; r++) {
    const cells = rowNodes[r].children;
    const rowArr: CellValue[] = [];
    for (let c = 0; c < cells.length; c++) {
      const cell = cells[c];
      if (cell.localName !== 'c') continue;
      const ref = cell.getAttribute('r') || '';
      let colIdx = c;
      if (ref) {
        let i = 0;
        while (i < ref.length && ref.charCodeAt(i) >= 65) i++;
        if (i > 0) colIdx = colLettersToIndex(ref.slice(0, i));
      }
      const t = cell.getAttribute('t') || '';
      let val: CellValue = '';
      if (t === 'inlineStr') {
        const ts = cell.getElementsByTagName('t');
        for (let k = 0; k < ts.length; k++) val += ts[k].textContent || '';
      } else {
        let rawV = '';
        const ch = cell.children;
        for (let k = 0; k < ch.length; k++) {
          if (ch[k].localName === 'v') {
            rawV = ch[k].textContent || '';
            break;
          }
        }
        if (t === 's') val = sharedStrings[parseInt(rawV, 10)] ?? '';
        else if (t === 'str' || t === 'e') val = rawV;
        else if (t === 'b') val = rawV === '1' ? 'TRUE' : 'FALSE';
        else if (rawV !== '') {
          const num = Number(rawV);
          val = isNaN(num) ? rawV : num;
        }
      }
      rowArr[colIdx] = val;
    }
    rows.push(rowArr);
  }
  return rows;
}

export function parseCsvText(txt: string): CellValue[][] {
  const rows: CellValue[][] = [];
  let row: CellValue[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (inQ) {
      if (ch === '"' && txt[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQ = false;
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') {
        inQ = true;
      } else if (ch === ',') {
        row.push(cur);
        cur = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && txt[i + 1] === '\n') i++;
        row.push(cur);
        rows.push(row);
        row = [];
        cur = '';
      } else {
        cur += ch;
      }
    }
  }
  if (cur.length || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

function normCol(s: unknown): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

type ColumnKey =
  | 'billNo'
  | 'date'
  | 'customer'
  | 'place'
  | 'desc'
  | 'qty'
  | 'unit'
  | 'rate'
  | 'taxable'
  | 'cgst'
  | 'sgst'
  | 'total';

function detectColumns(rows: CellValue[][]): { headerRow: number; map: Partial<Record<ColumnKey, number>> } {
  const matchers: Record<ColumnKey, (v: string) => boolean> = {
    billNo: (v) => /^(billno|billnumber|invoiceno|invoicenumber|bill|invno)$/.test(v),
    date: (v) => /^(date|billdate|invoicedate|dated)$/.test(v),
    customer: (v) => /^(customer|customername|party|partyname|buyer|client)$/.test(v),
    place: (v) => /^(place|city|town|location|destination|address)$/.test(v),
    desc: (v) => /^(itemdescription|description|descriptionofgoods|item|itemname|particulars|product|goods)$/.test(v),
    qty: (v) => /^(qty|quantity|qnty)$/.test(v),
    unit: (v) => /^(unit|per|uom|units)$/.test(v),
    rate: (v) => /^(raters|rate|price|unitprice|rateinrs)$/.test(v),
    taxable: (v) => /^(taxableamount|taxablevalue|taxable|amount|basicamount)$/.test(v),
    cgst: (v) => /^cgst/.test(v),
    sgst: (v) => /^(sgst|utgst)/.test(v),
    total: (v) => /^(totalamount|total|netamount|billamount|invoiceamount)$/.test(v),
  };

  for (let r = 0; r < Math.min(30, rows.length); r++) {
    const row = rows[r] || [];
    const map: Partial<Record<ColumnKey, number>> = {};
    let hits = 0;
    for (let c = 0; c < row.length; c++) {
      const nv = normCol(row[c]);
      if (!nv) continue;
      for (const [k, fn] of Object.entries(matchers) as [ColumnKey, (v: string) => boolean][]) {
        if (map[k] === undefined && fn(nv)) {
          map[k] = c;
          hits++;
          break;
        }
      }
    }
    if (hits >= 4 && map.billNo !== undefined && map.desc !== undefined) {
      return { headerRow: r, map };
    }
  }
  throw new Error('Header row not detected (verify Bill No, Item Description, Qty, Rate columns).');
}

export function groupBillsFromRows(rows: CellValue[][]): { list: InvoiceBill[]; autoCalcCount: number } {
  const { headerRow, map } = detectColumns(rows);
  const billMap = new Map<string, InvoiceBill>();
  let autoCalcCount = 0;

  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0) continue;
    const billStr = map.billNo !== undefined ? String(row[map.billNo] ?? '').trim() : '';
    const descStr = map.desc !== undefined ? String(row[map.desc] ?? '').trim() : '';
    const custStr = map.customer !== undefined ? String(row[map.customer] ?? '').trim() : '';
    if (!billStr && !descStr) continue;
    if (
      billStr.toLowerCase().includes('grand total') ||
      custStr.toLowerCase().includes('grand total') ||
      descStr.toLowerCase().includes('grand total')
    ) {
      continue;
    }
    if (!billStr || !descStr) continue;

    const qty = map.qty !== undefined ? Number(row[map.qty]) || 0 : 0;
    const unitLower = (map.unit !== undefined ? String(row[map.unit] ?? '').trim() : '').toLowerCase();
    const rate = map.rate !== undefined ? Number(row[map.rate]) || 0 : 0;
    const rawTaxable = map.taxable !== undefined ? row[map.taxable] : '';
    const hasTaxable = rawTaxable !== '' && rawTaxable !== undefined && !isNaN(Number(rawTaxable));
    const taxable = hasTaxable ? round2(Number(rawTaxable)) : round2(qty * rate);
    if (!hasTaxable) autoCalcCount++;

    const rawCgst = map.cgst !== undefined ? row[map.cgst] : '';
    const cgst =
      rawCgst !== '' && rawCgst !== undefined && !isNaN(Number(rawCgst))
        ? round2(Number(rawCgst))
        : round2(taxable * 0.09);

    const rawSgst = map.sgst !== undefined ? row[map.sgst] : '';
    const sgst =
      rawSgst !== '' && rawSgst !== undefined && !isNaN(Number(rawSgst))
        ? round2(Number(rawSgst))
        : round2(taxable * 0.09);

    const rawTotal = map.total !== undefined ? row[map.total] : '';
    const total =
      rawTotal !== '' && rawTotal !== undefined && !isNaN(Number(rawTotal))
        ? round2(Number(rawTotal))
        : round2(taxable + cgst + sgst);

    const dateObj = map.date !== undefined ? parseExcelDate(row[map.date]) : { display: '', iso: '' };
    const placeStr = map.place !== undefined ? String(row[map.place] ?? '').trim() : '';

    if (!billMap.has(billStr)) {
      billMap.set(billStr, {
        billNo: billStr,
        billNum: /^[0-9]+$/.test(billStr) ? parseInt(billStr, 10) : NaN,
        dateDisplay: dateObj.display,
        dateIso: dateObj.iso,
        customer: custStr || 'Cash',
        place: placeStr,
        items: [],
        totalTaxable: 0,
        totalCgst: 0,
        totalSgst: 0,
        grandTotal: 0,
      });
    }

    const b = billMap.get(billStr)!;
    b.items.push({
      sl: b.items.length + 1,
      desc: descStr,
      qty,
      unit: unitLower,
      rate,
      taxable,
      cgstRate: '9%',
      cgst,
      sgstRate: '9%',
      sgst,
      total,
    });
    b.totalTaxable = round2(b.totalTaxable + taxable);
    b.totalCgst = round2(b.totalCgst + cgst);
    b.totalSgst = round2(b.totalSgst + sgst);
    b.grandTotal = round2(b.totalTaxable + b.totalCgst + b.totalSgst);
  }

  return { list: Array.from(billMap.values()), autoCalcCount };
}

export const DEMO_ROWS: CellValue[][] = [
  ['Bill No', 'Date', 'Customer', 'Place', 'Item Description', 'Qty', 'Unit', 'Rate (Rs)', 'Taxable Amount', 'CGST (9%)', 'SGST (9%)', 'Total Amount'],
  ['2001', '01-Apr-2026', 'Cash', 'Godda', 'Tower Bolt 6 inch', 5, 'Pcs', 110, 550, 49.5, 49.5, 649],
  ['2001', '01-Apr-2026', 'Cash', 'Godda', 'Cpvc Elbow 1 inch', 13, 'Pcs', 32, 416, 37.44, 37.44, 490.88],
  ['2001', '01-Apr-2026', 'Cash', 'Godda', 'Brass Stop Cock 3/4inch', 5, 'Pcs', 190, 950, 85.5, 85.5, 1121],
  ['2001', '01-Apr-2026', 'Cash', 'Godda', 'Iron Pan (Tasla)', 7, 'Pcs', 140, 980, 88.2, 88.2, 1156.4],
  ['2001', '01-Apr-2026', 'Cash', 'Godda', 'Switch 6A', 27, 'Pcs', 38, 1026, 92.34, 92.34, 1210.68],
  ['2001', '01-Apr-2026', 'Cash', 'Godda', 'Ms Angle 40*40', 40, 'Kg', 66, 2640, 237.6, 237.6, 3115.2],
  ['2004', '01-Apr-2026', 'Cash', 'Godda', 'Spade (Fawda)', 4, 'Pcs', 320, 1280, 115.2, 115.2, 1510.4],
  ['2004', '01-Apr-2026', 'Cash', 'Godda', 'Trowel (Karni)', 4, 'Pcs', 90, 360, 32.4, 32.4, 424.8],
  ['2004', '01-Apr-2026', 'Cash', 'Godda', 'MS Flat Bar 25*5', 40, 'Kg', 64, 2560, 230.4, 230.4, 3020.8],
  ['2004', '01-Apr-2026', 'Cash', 'Godda', 'Water Tank 500 Ltr', 1, 'Pcs', 3800, 3800, 342, 342, 4484],
  ['2004', '01-Apr-2026', 'Cash', 'Godda', 'Door Hinge 4 inch', 23, 'Pcs', 45, 1035, 93.15, 93.15, 1221.3],
  ['2004', '01-Apr-2026', 'Cash', 'Godda', 'White Cement 5 Kg', 3, 'Pkt', 230, 690, 62.1, 62.1, 814.2],
  ['2004', '01-Apr-2026', 'Cash', 'Godda', 'Playwood 18mm (8*4)', 1, 'Sheet', 1650, 1650, 148.5, 148.5, 1947],
];
