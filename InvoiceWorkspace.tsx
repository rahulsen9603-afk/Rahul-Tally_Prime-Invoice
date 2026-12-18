import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  IndianRupee,
  Lock,
  Play,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { BrandCrest } from './BrandCrest';
import { InvoiceSvgRenderer } from './InvoiceSvgRenderer';
import {
  AuthMode,
  getTodayDaySuffixes,
  resetSecurityVault,
  updateAutoLockTimer,
  updateSecurityVault,
} from '../utils/security';
import {
  DEFAULT_SETTINGS,
  DEMO_ROWS,
  formatINR,
  formatIndianInt,
  groupBillsFromRows,
  InvoiceBill,
  InvoiceSettings,
  loadSavedSettings,
  PaperSizeId,
  parseCsvText,
  parseXlsxFile,
  round2,
  SETTINGS_STORAGE_KEY,
  ShadeModeId,
  SummaryRow,
  ThemeId,
  ZipFilterMode,
} from '../utils/tallyData';
import {
  buildZipBlob,
  generateBillPdfBytes,
  safeFileName,
  triggerDownload,
} from '../utils/tallyInvoice';

interface InvoiceWorkspaceProps {
  authMode: Exclude<AuthMode, 'locked'>;
  ownerToken: string | null;
  initialAutoLockMinutes: number;
  onLockStudio: (reason?: string) => void;
}

type LeftTabId = 'bills' | 'bulk' | 'report' | 'settings';
type BannerState = { msg: string; type: 'ok' | 'err' | 'info' } | null;

const LIST_PAGE_SIZE = 200;

export const InvoiceWorkspace: React.FC<InvoiceWorkspaceProps> = ({
  authMode,
  ownerToken,
  initialAutoLockMinutes,
  onLockStudio,
}) => {
  const isOwner = authMode === 'owner' && Boolean(ownerToken);

  const [settings, setSettings] = useState<InvoiceSettings>(() => loadSavedSettings());
  const [bills, setBills] = useState<InvoiceBill[]>([]);
  const [autoCalcCount, setAutoCalcCount] = useState(0);
  const [selectedBillNo, setSelectedBillNo] = useState<string | null>(null);
  const [fileNameLabel, setFileNameLabel] = useState('No file selected');
  const [isDragOver, setIsDragOver] = useState(false);

  const [activeTab, setActiveTab] = useState<LeftTabId>('bills');
  const [searchQuery, setSearchQuery] = useState('');
  const [jumpBillInput, setJumpBillInput] = useState('');
  const [currentListPage, setCurrentListPage] = useState(0);

  const [zipMode, setZipMode] = useState<ZipFilterMode>('all');
  const [fromBill, setFromBill] = useState('');
  const [toBill, setToBill] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [zipProgress, setZipProgress] = useState<number | null>(null);
  const cancelZipRef = useRef(false);

  const [zoom, setZoom] = useState('fit');
  const [showHelp, setShowHelp] = useState(false);

  const [uploadStatus, setUploadStatus] = useState<BannerState>(null);
  const [dlStatus, setDlStatus] = useState<BannerState>(null);
  const [zipStatus, setZipStatus] = useState<BannerState>(null);
  const [settingsStatus, setSettingsStatus] = useState<BannerState>(null);

  // Owner Security Vault state
  const [vaultUserId, setVaultUserId] = useState('');
  const [vaultPassword, setVaultPassword] = useState('');
  const [autoLockMinutes, setAutoLockMinutes] = useState(initialAutoLockMinutes);
  const [vaultStatus, setVaultStatus] = useState<BannerState>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastActivityRef = useRef<number>(Date.now());

  // Sync theme attribute to document.documentElement
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  // Inactivity Auto-Lock Monitor (Owner Mode only)
  useEffect(() => {
    if (!isOwner || autoLockMinutes <= 0) return;
    lastActivityRef.current = Date.now();

    const bumpActivity = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ['mousemove', 'keydown', 'mousedown', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, bumpActivity, { passive: true }));

    const interval = window.setInterval(() => {
      const idleMs = Date.now() - lastActivityRef.current;
      if (idleMs >= autoLockMinutes * 60_000) {
        onLockStudio(`Workspace auto-locked after ${autoLockMinutes} minutes of inactivity.`);
      }
    }, 15_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bumpActivity));
      window.clearInterval(interval);
    };
  }, [isOwner, autoLockMinutes, onLockStudio]);

  const updateSettings = (patch: Partial<InvoiceSettings>, showSavedToast = false) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (isOwner) {
        try {
          localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage error
        }
      }
      return next;
    });
    if (showSavedToast) {
      if (!isOwner) {
        setSettingsStatus({
          msg: 'Demo Preview Mode: Settings changes cannot be saved permanently.',
          type: 'err',
        });
      } else {
        setSettingsStatus({ msg: 'Company & invoice settings saved locally.', type: 'ok' });
      }
    }
  };

  const filteredBills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bills;
    return bills.filter(
      (b) =>
        b.billNo.toLowerCase().includes(q) ||
        b.customer.toLowerCase().includes(q) ||
        b.place.toLowerCase().includes(q)
    );
  }, [bills, searchQuery]);

  const totalListPages = Math.max(1, Math.ceil(filteredBills.length / LIST_PAGE_SIZE));
  const safeListPage = Math.min(currentListPage, totalListPages - 1);
  const visibleSlice = filteredBills.slice(
    safeListPage * LIST_PAGE_SIZE,
    safeListPage * LIST_PAGE_SIZE + LIST_PAGE_SIZE
  );

  const selectedBill = useMemo(
    () => bills.find((b) => b.billNo === selectedBillNo) || null,
    [bills, selectedBillNo]
  );

  const selectedIndexInFiltered = useMemo(
    () => (selectedBill ? filteredBills.findIndex((b) => b.billNo === selectedBill.billNo) : -1),
    [filteredBills, selectedBill]
  );

  const kpis = useMemo(() => {
    let items = 0;
    let tax = 0;
    let gst = 0;
    let net = 0;
    let minIso = '';
    let maxIso = '';
    let minDisp = '';
    let maxDisp = '';
    const custMap = new Map<string, SummaryRow>();

    for (const b of bills) {
      items += b.items.length;
      tax += b.totalTaxable;
      gst += b.totalCgst + b.totalSgst;
      net += b.grandTotal;
      if (b.dateIso) {
        if (!minIso || b.dateIso < minIso) {
          minIso = b.dateIso;
          minDisp = b.dateDisplay;
        }
        if (!maxIso || b.dateIso > maxIso) {
          maxIso = b.dateIso;
          maxDisp = b.dateDisplay;
        }
      }
      const key = `${b.customer}||${b.place}`;
      if (!custMap.has(key)) {
        custMap.set(key, {
          customer: b.customer,
          place: b.place,
          bills: 0,
          taxable: 0,
          gst: 0,
          net: 0,
        });
      }
      const r = custMap.get(key)!;
      r.bills += 1;
      r.taxable = round2(r.taxable + b.totalTaxable);
      r.gst = round2(r.gst + b.totalCgst + b.totalSgst);
      r.net = round2(r.net + b.grandTotal);
    }

    return {
      totalBills: bills.length,
      items,
      tax,
      gst,
      net,
      dateRange: minDisp ? (minDisp === maxDisp ? minDisp : `${minDisp} → ${maxDisp}`) : '—',
      summaryRows: Array.from(custMap.values()).sort((a, b) => b.net - a.net),
    };
  }, [bills]);

  // ---------- Handlers (strictly guarded by isOwner) ----------
  const handleLoadDemo = () => {
    const parsed = groupBillsFromRows(DEMO_ROWS);
    setBills(parsed.list);
    setAutoCalcCount(0);
    setCurrentListPage(0);
    setSelectedBillNo(parsed.list[0]?.billNo || null);
    setFileNameLabel('Demo Data (Bills 2001 & 2004)');
    setUploadStatus({
      msg: 'Demo Bills (2001 & 2004) loaded for live invoice inspection.',
      type: 'ok',
    });
    setDlStatus(null);
  };

  const handleFileImport = async (file: File | undefined) => {
    if (!file) return;
    if (!isOwner) {
      setUploadStatus({
        msg: 'Demo Preview Mode: Excel/CSV import is restricted to Owner Studio.',
        type: 'err',
      });
      return;
    }
    setFileNameLabel(file.name);
    setUploadStatus({ msg: 'Parsing spreadsheet data...', type: 'info' });
    try {
      const rows = file.name.toLowerCase().endsWith('.csv')
        ? parseCsvText(await file.text())
        : await parseXlsxFile(await file.arrayBuffer());
      const parsed = groupBillsFromRows(rows);
      if (!parsed.list.length) throw new Error('No valid invoice rows found.');
      setBills(parsed.list);
      setAutoCalcCount(parsed.autoCalcCount);
      setCurrentListPage(0);
      setSelectedBillNo(parsed.list[0].billNo);
      setDlStatus(null);
      setUploadStatus({
        msg: `Successfully loaded ${parsed.list.length} tax invoices.`,
        type: 'ok',
      });
    } catch (err) {
      setBills([]);
      setSelectedBillNo(null);
      setAutoCalcCount(0);
      setUploadStatus({
        msg: 'Error: ' + (err instanceof Error ? err.message : String(err)),
        type: 'err',
      });
    }
  };

  const handleJumpBill = () => {
    const val = jumpBillInput.trim().toLowerCase();
    if (!val || !bills.length) return;
    const idx = bills.findIndex((b) => b.billNo.toLowerCase() === val);
    if (idx < 0) {
      setDlStatus({ msg: `Bill #${val} not found in loaded records.`, type: 'err' });
      return;
    }
    setSearchQuery('');
    setSelectedBillNo(bills[idx].billNo);
    setCurrentListPage(Math.floor(idx / LIST_PAGE_SIZE));
    setDlStatus({ msg: `Opened Bill ${bills[idx].billNo}.`, type: 'ok' });
  };

  const handleSinglePdfDownload = () => {
    if (!selectedBill) return;
    if (!isOwner) {
      setDlStatus({
        msg: 'Demo Preview Mode: PDF export is locked.',
        type: 'err',
      });
      return;
    }
    try {
      const pdfBytes = generateBillPdfBytes(selectedBill, settings);
      const copy = new Uint8Array(pdfBytes.length);
      copy.set(pdfBytes);
      const fname = safeFileName((settings.prefix || '') + selectedBill.billNo) + '.pdf';
      triggerDownload(new Blob([copy], { type: 'application/pdf' }), fname);
      setDlStatus({ msg: `${fname} downloaded.`, type: 'ok' });
    } catch (err) {
      setDlStatus({
        msg: 'PDF Error: ' + (err instanceof Error ? err.message : String(err)),
        type: 'err',
      });
    }
  };

  const handlePrintInvoice = () => {
    if (!selectedBill) return;
    if (!isOwner) {
      setDlStatus({
        msg: 'Demo Preview Mode: Print and Save-as-PDF are locked.',
        type: 'err',
      });
      return;
    }
    window.print();
  };

  const handleBulkZipDownload = async () => {
    if (!bills.length) return;
    if (!isOwner) {
      setZipStatus({
        msg: 'Demo Preview Mode: Bulk ZIP export is locked.',
        type: 'err',
      });
      return;
    }

    let target = bills;
    if (zipMode === 'filtered') {
      target = filteredBills;
    } else if (zipMode === 'billRange') {
      const f = Number(fromBill.trim());
      const t = Number(toBill.trim());
      if (!fromBill.trim() || !toBill.trim() || isNaN(f) || isNaN(t)) {
        setZipStatus({ msg: 'Enter valid From Bill No and To Bill No.', type: 'err' });
        return;
      }
      const lo = Math.min(f, t);
      const hi = Math.max(f, t);
      target = bills.filter((b) => !isNaN(b.billNum) && b.billNum >= lo && b.billNum <= hi);
    } else if (zipMode === 'dateRange') {
      if (!fromDate || !toDate) {
        setZipStatus({ msg: 'Select both From Date and To Date.', type: 'err' });
        return;
      }
      target = bills.filter((b) => b.dateIso && b.dateIso >= fromDate && b.dateIso <= toDate);
    }

    if (!target.length) {
      setZipStatus({ msg: 'No bills match the selected range.', type: 'err' });
      return;
    }

    cancelZipRef.current = false;
    setZipProgress(0);
    setZipStatus({ msg: `Generating 0 / ${target.length} PDFs...`, type: 'info' });

    try {
      const files: Array<{ name: string; bytes: Uint8Array }> = [];
      for (let i = 0; i < target.length; i++) {
        if (cancelZipRef.current) {
          setZipStatus({ msg: 'Bulk ZIP export cancelled.', type: 'err' });
          setZipProgress(null);
          return;
        }
        const b = target[i];
        files.push({
          name: `${safeFileName((settings.prefix || '') + b.billNo)}.pdf`,
          bytes: generateBillPdfBytes(b, settings),
        });
        if ((i + 1) % 50 === 0 || i === target.length - 1) {
          const pct = Math.round(((i + 1) / target.length) * 100);
          setZipProgress(pct);
          setZipStatus({ msg: `${i + 1} / ${target.length} PDFs prepared (${pct}%)...`, type: 'info' });
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      setZipStatus({ msg: 'Packaging ZIP archive...', type: 'info' });
      await new Promise((r) => setTimeout(r, 0));
      const zipBlob = buildZipBlob(files);
      const zipName = `Tax_Invoices_${safeFileName(target[0].billNo)}_to_${safeFileName(
        target[target.length - 1].billNo
      )}.zip`;
      triggerDownload(zipBlob, zipName);
      setZipStatus({
        msg: `Completed: ${target.length} invoices exported to ${zipName}.`,
        type: 'ok',
      });
    } catch (err) {
      setZipStatus({
        msg: 'ZIP Error: ' + (err instanceof Error ? err.message : String(err)),
        type: 'err',
      });
    } finally {
      setZipProgress(null);
    }
  };

  const handleExportSummaryCsv = () => {
    if (!kpis.summaryRows.length) return;
    if (!isOwner) {
      setDlStatus({
        msg: 'Demo Preview Mode: Summary CSV export is locked.',
        type: 'err',
      });
      return;
    }
    const lines = ['Customer,Place,Bills,Taxable,GST,Net Total'];
    for (const r of kpis.summaryRows) {
      lines.push(
        `"${r.customer.replace(/"/g, '""')}","${r.place.replace(/"/g, '""')}",${
          r.bills
        },${r.taxable.toFixed(2)},${r.gst.toFixed(2)},${r.net.toFixed(2)}`
      );
    }
    triggerDownload(
      new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' }),
      'sales_summary_report.csv'
    );
  };

  const handleBackupSettings = () => {
    if (!isOwner) {
      setSettingsStatus({ msg: 'Demo Preview Mode: Backup JSON is locked.', type: 'err' });
      return;
    }
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    triggerDownload(blob, 'rahul_tally_settings.json');
  };

  const handleRestoreSettings = async (file: File | undefined) => {
    if (!file) return;
    if (!isOwner) {
      setSettingsStatus({ msg: 'Demo Preview Mode: Restore JSON is locked.', type: 'err' });
      return;
    }
    try {
      const obj = JSON.parse(await file.text()) as Partial<InvoiceSettings>;
      updateSettings({ ...DEFAULT_SETTINGS, ...obj }, true);
    } catch {
      setSettingsStatus({ msg: 'Invalid JSON settings file.', type: 'err' });
    }
  };

  const handleSaveVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const res = await updateSecurityVault(
      ownerToken,
      ownerToken,
      vaultUserId,
      vaultPassword,
      autoLockMinutes
    );
    if (!res.ok) {
      setVaultStatus({ msg: res.error || 'Failed to update security credentials.', type: 'err' });
      return;
    }
    setVaultUserId('');
    setVaultPassword('');
    setVaultStatus({
      msg: `Owner credentials updated. Remember to append today's day + hold Shift for Owner Studio.`,
      type: 'ok',
    });
  };

  const handleAutoLockChange = (minutes: number) => {
    setAutoLockMinutes(minutes);
    if (isOwner) {
      updateAutoLockTimer(ownerToken, ownerToken, minutes);
      setVaultStatus({
        msg:
          minutes > 0
            ? `Inactivity auto-lock set to ${minutes} minutes.`
            : 'Inactivity auto-lock turned off.',
        type: 'ok',
      });
    }
  };

  const handleResetVault = () => {
    if (!isOwner) return;
    const ok = resetSecurityVault(ownerToken, ownerToken);
    if (ok) {
      setAutoLockMinutes(15);
      setVaultStatus({ msg: 'Security vault reset to factory defaults.', type: 'ok' });
    }
  };

  const renderStatus = (st: BannerState) => {
    if (!st) return null;
    const cls =
      st.type === 'ok'
        ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800'
        : st.type === 'err'
          ? 'bg-red-50 text-red-900 border-red-200 dark:bg-red-950/50 dark:text-red-200 dark:border-red-800'
          : 'bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800';
    return (
      <div className={`mt-2.5 px-3 py-2 rounded-xl border text-xs leading-relaxed ${cls}`}>
        {st.msg}
      </div>
    );
  };

  const inputCls =
    'w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs text-[var(--text)] focus:outline-none focus:border-[var(--primary-2)] focus:ring-2 focus:ring-[var(--primary-glow)] studio-transition';

  const todayDaySample = getTodayDaySuffixes()[0];

  return (
    <div className="min-h-screen flex flex-col">
      {/* TOP COMMAND HEADER */}
      <header
        className="no-print sticky top-0 z-40 px-4 sm:px-6 py-3 text-white shadow-[0_6px_24px_rgba(6,11,28,0.28)] border-b border-amber-300/20"
        style={{
          background: 'linear-gradient(120deg, var(--header-from) 0%, var(--header-to) 100%)',
        }}
      >
        <div className="max-w-[1680px] mx-auto flex items-center justify-between gap-4 flex-wrap">
          <BrandCrest
            size="sm"
            subtitle={`${settings.name || 'Rahul Enterprises'} · Tally Prime Tax Invoice & Bulk ZIP Engine`}
          />

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-indigo-100/80 hidden lg:inline whitespace-nowrap mr-1">
              {isOwner
                ? `Owner Studio · ${autoLockMinutes > 0 ? `Auto-Lock ${autoLockMinutes}m` : 'Manual Lock'}`
                : 'Demo Preview · Offline Ready'}
            </span>

            <select
              aria-label="UI Theme"
              value={settings.theme}
              onChange={(e) => updateSettings({ theme: e.target.value as ThemeId })}
              className="bg-white/10 hover:bg-white/15 text-white border border-white/25 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-300/50 studio-transition [&>option]:text-slate-900 [&>option]:bg-white"
            >
              <option value="navy">Executive Royal Indigo</option>
              <option value="emerald">Emerald Fintech</option>
              <option value="cobalt">Swiss Cobalt</option>
              <option value="dark">Midnight Obsidian</option>
            </select>

            <button
              type="button"
              onClick={handleLoadDemo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/25 studio-transition whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
            >
              <Play className="w-3.5 h-3.5 text-amber-300" strokeWidth={2} />
              <span>Demo Bill 2001</span>
            </button>

            <button
              type="button"
              onClick={() => setShowHelp((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/25 studio-transition whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
            >
              <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.8} />
              <span>Guide</span>
            </button>

            <a
              href="/Rahul_Tally_Prime_Invoice.html"
              download="Rahul_Tally_Prime_Invoice.html"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/25 studio-transition whitespace-nowrap shrink-0 text-white no-underline active:scale-[0.98]"
            >
              <Download className="w-3.5 h-3.5 text-amber-300" strokeWidth={1.8} />
              <span>Download HTML</span>
            </a>

            <button
              type="button"
              onClick={() => onLockStudio()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-[#fae28a] to-[#d4af37] text-slate-950 hover:brightness-105 studio-transition whitespace-nowrap shrink-0 cursor-pointer shadow-sm active:scale-[0.98]"
            >
              <Lock className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Lock Studio</span>
            </button>
          </div>
        </div>
      </header>

      {/* DEMO MODE NOTICE BANNER */}
      {!isOwner && (
        <div className="no-print max-w-[1680px] w-full mx-auto px-4 sm:px-6 pt-3.5">
          <div className="rounded-xl border border-amber-300/65 bg-amber-50/95 dark:bg-amber-950/35 dark:border-amber-700/50 px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap text-xs text-amber-950 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" strokeWidth={1.8} />
              <span>
                <strong>Demo Preview Mode:</strong> Demo Bills (2001 &amp; 2004) and the live Tally invoice layout are active for review. Excel/CSV import, PDF downloads, Bulk ZIP export, and Print remain locked.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onLockStudio()}
              className="px-3 py-1 rounded-lg border border-amber-400/70 font-semibold hover:bg-amber-200/45 dark:hover:bg-amber-800/45 studio-transition whitespace-nowrap cursor-pointer"
            >
              Return to Sign In
            </button>
          </div>
        </div>
      )}

      {/* HELP GUIDE */}
      {showHelp && (
        <div className="no-print max-w-[1680px] w-full mx-auto px-4 sm:px-6 pt-3.5">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs leading-relaxed shadow-sm">
            <strong className="text-sm font-display">Excel (.xlsx / .csv) Format &amp; Features Guide</strong>
            <ul className="mt-2 ml-4 list-disc space-y-1 text-[var(--muted)]">
              <li>
                Upload an <code>.xlsx</code> or <code>.csv</code> workbook — if a <code>Sales Data</code> sheet exists, it is selected automatically; otherwise the first sheet is read.
              </li>
              <li>
                Auto-detected columns: <code>Bill No</code>, <code>Date</code>, <code>Customer</code>, <code>Place</code>, <code>Item Description</code>, <code>Qty</code>, <code>Unit</code>, <code>Rate (Rs)</code>, <code>Taxable Amount</code>, <code>CGST (9%)</code>, <code>SGST (9%)</code>, <code>Total Amount</code>.
              </li>
              <li>
                <code>GRAND TOTAL</code> and blank rows are skipped automatically, and missing formula cached values are recalculated locally.
              </li>
              <li>
                <strong>Grey Shade:</strong> Defaults to Tally Prime zebra shading across <strong>alternating item rows (1, 3, 5...), Taxable Subtotal, and CGST</strong>.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* EXECUTIVE KPI BAR */}
      <section className="no-print max-w-[1680px] w-full mx-auto px-4 sm:px-6 pt-4">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            {
              label: 'Total Bills',
              val: formatIndianInt(String(kpis.totalBills)),
              sub: `${formatIndianInt(String(kpis.items))} line items`,
              icon: FileText,
            },
            {
              label: 'Taxable Value',
              val: `₹ ${formatINR(kpis.tax)}`,
              sub: 'Pre-tax subtotal',
              icon: IndianRupee,
            },
            {
              label: 'Total GST (18%)',
              val: `₹ ${formatINR(kpis.gst)}`,
              sub: 'CGST 9% + SGST 9%',
              icon: ShieldCheck,
            },
            {
              label: 'Net Invoice Value',
              val: `₹ ${formatINR(kpis.net)}`,
              sub: 'Grand bill total',
              icon: TrendingUp,
            },
            {
              label: 'Date Range',
              val: kpis.dateRange,
              sub:
                autoCalcCount > 0
                  ? `${autoCalcCount} formula rows calculated`
                  : bills.length
                    ? 'All values verified'
                    : 'Ready for Excel',
              icon: Calendar,
              smallVal: true,
            },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <div
                key={k.label}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    {k.label}
                  </div>
                  <div
                    className={`font-mono-num font-bold text-[var(--text)] mt-1 truncate ${
                      k.smallVal ? 'text-sm' : 'text-[17px]'
                    }`}
                  >
                    {k.val}
                  </div>
                  <div className="text-[11px] text-[var(--muted)] mt-0.5 truncate">{k.sub}</div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary-2)] border border-[var(--border)] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" strokeWidth={1.8} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* MAIN WORKSPACE GRID */}
      <main className="max-w-[1680px] w-full mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 xl:grid-cols-[415px_1fr] gap-4 items-start flex-1">
        {/* LEFT CONTROL COLUMN */}
        <aside className="no-print space-y-4">
          {/* 1. EXCEL IMPORT CARD */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[var(--border)]">
              <div className="flex items-center gap-2 font-display font-bold text-sm text-[var(--primary-2)]">
                <Upload className="w-4 h-4" strokeWidth={1.8} />
                <span>1. Excel Data Import</span>
              </div>
              <span className="text-[11px] text-[var(--muted)]">.xlsx · .csv</span>
            </div>

            <div
              onClick={() => {
                if (!isOwner) {
                  setUploadStatus({
                    msg: 'Demo Preview Mode: Excel/CSV import is locked.',
                    type: 'err',
                  });
                  return;
                }
                fileInputRef.current?.click();
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                handleFileImport(e.dataTransfer.files?.[0]);
              }}
              className={`rounded-xl border-2 border-dashed p-4 text-center cursor-pointer studio-transition ${
                !isOwner
                  ? 'border-slate-300 dark:border-slate-700 bg-[var(--surface-2)] opacity-75'
                  : isDragOver
                    ? 'border-[var(--primary-2)] bg-[var(--primary-soft)] scale-[0.99]'
                    : 'border-[var(--primary-2)] bg-[var(--primary-soft)] hover:brightness-98'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv"
                className="hidden"
                onChange={(e) => handleFileImport(e.target.files?.[0])}
              />
              <div className="flex items-center justify-center gap-1.5 font-semibold text-xs text-[var(--primary-2)] mb-1">
                {!isOwner && <Lock className="w-3.5 h-3.5" strokeWidth={1.8} />}
                <span>
                  {isOwner
                    ? 'Click or drop Excel (.xlsx / .csv) file here'
                    : 'Excel / CSV Import Locked (Demo Preview)'}
                </span>
              </div>
              <div className="text-[11px] text-[var(--muted)] truncate">{fileNameLabel}</div>
            </div>
            {renderStatus(uploadStatus)}
          </div>

          {/* 2. NAVIGATION & TOOLS CARD */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--surface-3)] border border-[var(--border)] mb-4">
              {(
                [
                  { id: 'bills', label: 'Bills' },
                  { id: 'bulk', label: 'Bulk ZIP' },
                  { id: 'report', label: 'Report' },
                  { id: 'settings', label: 'Settings' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold studio-transition whitespace-nowrap cursor-pointer ${
                    activeTab === t.id
                      ? 'bg-[var(--surface)] text-[var(--primary-2)] shadow-sm'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* TAB 1: BILLS */}
            {activeTab === 'bills' && (
              <div>
                <div className="flex gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      className="w-3.5 h-3.5 text-[var(--muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={1.8}
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setCurrentListPage(0);
                      }}
                      placeholder="Search Bill, Customer, Place..."
                      className="w-full pl-8 pr-2.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs focus:outline-none focus:border-[var(--primary-2)] focus:ring-2 focus:ring-[var(--primary-glow)]"
                    />
                  </div>
                  <input
                    type="text"
                    value={jumpBillInput}
                    onChange={(e) => setJumpBillInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleJumpBill()}
                    placeholder="Bill #"
                    className="w-[72px] px-2.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs focus:outline-none focus:border-[var(--primary-2)]"
                  />
                  <button
                    type="button"
                    onClick={handleJumpBill}
                    className="px-3.5 py-2 rounded-xl bg-[var(--primary-2)] text-white text-xs font-semibold hover:brightness-105 active:scale-[0.98] studio-transition cursor-pointer shrink-0"
                  >
                    Go
                  </button>
                </div>

                <div className="mt-3 max-h-[340px] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-2)] divide-y divide-[var(--border)]">
                  {visibleSlice.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[var(--muted)]">
                      {bills.length === 0
                        ? 'Upload Excel data or click "Demo Bill 2001" in the top bar'
                        : 'No matching bills found'}
                    </div>
                  ) : (
                    visibleSlice.map((b) => {
                      const active = selectedBill?.billNo === b.billNo;
                      return (
                        <button
                          key={b.billNo}
                          type="button"
                          onClick={() => setSelectedBillNo(b.billNo)}
                          className={`w-full text-left px-3 py-2.5 grid grid-cols-[56px_68px_1fr_84px] gap-1.5 items-center text-xs studio-transition cursor-pointer ${
                            active
                              ? 'bg-[var(--primary-2)] text-white font-semibold'
                              : 'hover:bg-[var(--primary-soft)]'
                          }`}
                        >
                          <span className="font-mono-num font-bold truncate">{b.billNo}</span>
                          <span className="truncate opacity-90">{b.dateDisplay}</span>
                          <span className="truncate">
                            {b.customer}
                            {b.place ? ` (${b.place})` : ''}
                          </span>
                          <span className="font-mono-num text-right">{formatINR(b.grandTotal)}</span>
                        </button>
                      );
                    })
                  )}
                </div>

                {totalListPages > 1 && (
                  <div className="flex items-center justify-between mt-3 text-xs text-[var(--muted)]">
                    <button
                      type="button"
                      disabled={safeListPage === 0}
                      onClick={() => setCurrentListPage((p) => Math.max(0, p - 1))}
                      className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] disabled:opacity-40 cursor-pointer studio-transition"
                    >
                      &lt; Prev
                    </button>
                    <span>
                      Page {safeListPage + 1} / {totalListPages} ({filteredBills.length} bills)
                    </span>
                    <button
                      type="button"
                      disabled={safeListPage >= totalListPages - 1}
                      onClick={() => setCurrentListPage((p) => Math.min(totalListPages - 1, p + 1))}
                      className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] disabled:opacity-40 cursor-pointer studio-transition"
                    >
                      Next &gt;
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: BULK ZIP */}
            {activeTab === 'bulk' && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[var(--muted)]">Export Filter Mode</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All Bills' },
                      { id: 'filtered', label: 'Search Filtered' },
                      { id: 'billRange', label: 'Bill No Range' },
                      { id: 'dateRange', label: 'Date Range' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setZipMode(m.id)}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold studio-transition cursor-pointer ${
                        zipMode === m.id
                          ? 'bg-[var(--primary-2)] text-white border-[var(--primary-2)]'
                          : 'bg-[var(--surface-2)] border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-3)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {zipMode === 'billRange' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        From Bill No
                      </label>
                      <input
                        type="text"
                        value={fromBill}
                        onChange={(e) => setFromBill(e.target.value)}
                        placeholder="1001"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        To Bill No
                      </label>
                      <input
                        type="text"
                        value={toBill}
                        onChange={(e) => setToBill(e.target.value)}
                        placeholder="6000"
                        className={inputCls}
                      />
                    </div>
                  </div>
                )}

                {zipMode === 'dateRange' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        From Date
                      </label>
                      <input
                        type="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        To Date
                      </label>
                      <input
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                  Selected Paper Size and Grey Shade preferences apply to every generated PDF. Files are named by Invoice No.
                </p>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!bills.length || zipProgress !== null || !isOwner}
                    onClick={handleBulkZipDownload}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-600 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer studio-transition"
                  >
                    {!isOwner ? (
                      <Lock className="w-3.5 h-3.5" strokeWidth={1.8} />
                    ) : (
                      <Archive className="w-3.5 h-3.5" strokeWidth={1.8} />
                    )}
                    <span>{isOwner ? 'Download Bulk ZIP' : 'Bulk ZIP Locked'}</span>
                  </button>

                  {zipProgress !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        cancelZipRef.current = true;
                      }}
                      className="px-3.5 py-2.5 rounded-xl bg-red-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Stop
                    </button>
                  )}
                </div>

                {zipProgress !== null && (
                  <div className="w-full h-3 bg-[var(--border)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all"
                      style={{ width: `${zipProgress}%` }}
                    />
                  </div>
                )}
                {renderStatus(zipStatus)}
              </div>
            )}

            {/* TAB 3: SALES SUMMARY REPORT */}
            {activeTab === 'report' && (
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-semibold">Customer &amp; Place Summary</span>
                  <button
                    type="button"
                    disabled={!kpis.summaryRows.length || !isOwner}
                    onClick={handleExportSummaryCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer studio-transition hover:bg-[var(--surface-3)]"
                  >
                    {!isOwner ? (
                      <Lock className="w-3.5 h-3.5" strokeWidth={1.8} />
                    ) : (
                      <FileSpreadsheet className="w-3.5 h-3.5" strokeWidth={1.8} />
                    )}
                    <span>Export CSV</span>
                  </button>
                </div>

                <div className="max-h-[320px] overflow-auto rounded-xl border border-[var(--border)]">
                  {kpis.summaryRows.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[var(--muted)]">
                      Summary appears here once bills are loaded
                    </div>
                  ) : (
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-[var(--surface-3)] text-[var(--muted)] border-b border-[var(--border)]">
                          <th className="text-left px-3 py-2 font-semibold">Customer / Place</th>
                          <th className="text-right px-3 py-2 font-semibold">Bills</th>
                          <th className="text-right px-3 py-2 font-semibold">Net (&#8377;)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {kpis.summaryRows.map((r, i) => (
                          <tr key={i} className="hover:bg-[var(--surface-2)] studio-transition">
                            <td className="px-3 py-2">
                              <div className="font-semibold">{r.customer}</div>
                              {r.place && <div className="text-[11px] text-[var(--muted)]">{r.place}</div>}
                            </td>
                            <td className="px-3 py-2 text-right font-mono-num">{r.bills}</td>
                            <td className="px-3 py-2 text-right font-mono-num">{formatINR(r.net)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: COMPANY SETTINGS & OWNER SECURITY VAULT */}
            {activeTab === 'settings' && (
              <div className="space-y-3">
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                      Company Name
                    </label>
                    <input
                      type="text"
                      value={settings.name}
                      onChange={(e) => updateSettings({ name: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                      Business / Tagline Line
                    </label>
                    <input
                      type="text"
                      value={settings.tagline}
                      onChange={(e) => updateSettings({ tagline: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        Address Line 1
                      </label>
                      <input
                        type="text"
                        value={settings.addr1}
                        onChange={(e) => updateSettings({ addr1: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        Address Line 2
                      </label>
                      <input
                        type="text"
                        value={settings.addr2}
                        onChange={(e) => updateSettings({ addr2: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        State Name
                      </label>
                      <input
                        type="text"
                        value={settings.state}
                        onChange={(e) => updateSettings({ state: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        State Code
                      </label>
                      <input
                        type="text"
                        value={settings.code}
                        onChange={(e) => updateSettings({ code: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        GSTIN (Optional)
                      </label>
                      <input
                        type="text"
                        value={settings.gstin}
                        onChange={(e) => updateSettings({ gstin: e.target.value })}
                        placeholder="Optional"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        Invoice Prefix
                      </label>
                      <input
                        type="text"
                        value={settings.prefix}
                        onChange={(e) => updateSettings({ prefix: e.target.value })}
                        placeholder="e.g. RE/"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        Mode/Terms of Payment
                      </label>
                      <input
                        type="text"
                        value={settings.payTerms}
                        onChange={(e) => updateSettings({ payTerms: e.target.value })}
                        placeholder="Optional"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        Terms of Delivery
                      </label>
                      <input
                        type="text"
                        value={settings.delTerms}
                        onChange={(e) => updateSettings({ delTerms: e.target.value })}
                        placeholder="Optional"
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 pt-1 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.showDest}
                      onChange={(e) => updateSettings({ showDest: e.target.checked })}
                      className="w-3.5 h-3.5"
                    />
                    <span>Show Place in top-right &quot;Destination&quot; box</span>
                  </label>

                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                      Declaration Text
                    </label>
                    <textarea
                      rows={2}
                      value={settings.decl}
                      onChange={(e) => updateSettings({ decl: e.target.value })}
                      className={inputCls}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        For Company
                      </label>
                      <input
                        type="text"
                        value={settings.forLine}
                        onChange={(e) => updateSettings({ forLine: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                        Signatory
                      </label>
                      <input
                        type="text"
                        value={settings.signLine}
                        onChange={(e) => updateSettings({ signLine: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => updateSettings({}, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--primary-2)] text-white text-xs font-semibold cursor-pointer studio-transition hover:brightness-105"
                    >
                      <Save className="w-3.5 h-3.5" strokeWidth={1.8} />
                      <span>Save Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleBackupSettings}
                      className="px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-semibold cursor-pointer studio-transition hover:bg-[var(--surface-3)]"
                    >
                      Backup JSON
                    </button>
                    <label className="px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-semibold cursor-pointer studio-transition hover:bg-[var(--surface-3)]">
                      Restore JSON
                      <input
                        type="file"
                        accept=".json"
                        className="hidden"
                        onChange={(e) => handleRestoreSettings(e.target.files?.[0])}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => updateSettings(DEFAULT_SETTINGS, true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-semibold cursor-pointer studio-transition hover:bg-[var(--surface-3)]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.8} />
                      <span>Reset</span>
                    </button>
                  </div>
                  {renderStatus(settingsStatus)}
                </div>

                {/* OWNER-ONLY SECURITY VAULT */}
                {isOwner && (
                  <form
                    onSubmit={handleSaveVault}
                    className="pt-4 mt-4 border-t border-[var(--border)] space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-xs text-[var(--primary-2)] flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4" strokeWidth={1.8} />
                        Owner Security Vault
                      </span>
                      <span className="font-mono-num text-[11px] text-[var(--muted)]">
                        Day Suffix: +{todayDaySample}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--muted)] leading-snug">
                      Owner unlock rule: append today&apos;s day number (e.g. <strong>{todayDaySample}</strong>) to your base password and hold <strong>Shift</strong> while signing in.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                          New User ID
                        </label>
                        <input
                          type="text"
                          value={vaultUserId}
                          onChange={(e) => setVaultUserId(e.target.value)}
                          placeholder="e.g. rahul"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                          New Base Password
                        </label>
                        <input
                          type="password"
                          value={vaultPassword}
                          onChange={(e) => setVaultPassword(e.target.value)}
                          placeholder="Min 6 chars"
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-xs text-[var(--muted)] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" strokeWidth={1.8} />
                        <span>Idle Auto-Lock</span>
                      </span>
                      <select
                        aria-label="Idle Auto-Lock Minutes"
                        value={autoLockMinutes}
                        onChange={(e) => handleAutoLockChange(Number(e.target.value))}
                        className="px-2.5 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium cursor-pointer"
                      >
                        <option value={15}>15 Minutes</option>
                        <option value={30}>30 Minutes</option>
                        <option value={0}>Off (Manual Lock)</option>
                      </select>
                    </div>

                    <div className="flex gap-2 pt-1">
                      <button
                        type="submit"
                        className="flex-1 py-2 px-3 rounded-xl bg-[var(--primary-2)] text-white text-xs font-semibold cursor-pointer studio-transition hover:brightness-105"
                      >
                        Update Credentials
                      </button>
                      <button
                        type="button"
                        onClick={handleResetVault}
                        className="py-2 px-3 rounded-xl border border-[var(--border)] text-xs font-semibold cursor-pointer studio-transition hover:bg-[var(--surface-3)]"
                      >
                        Reset Vault
                      </button>
                    </div>
                    {renderStatus(vaultStatus)}
                  </form>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT PREVIEW STUDIO */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
          <div className="no-print flex items-center justify-between flex-wrap gap-2 pb-3 mb-3 border-b border-[var(--border)]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                disabled={selectedIndexInFiltered <= 0}
                onClick={() => {
                  if (selectedIndexInFiltered > 0) {
                    setSelectedBillNo(filteredBills[selectedIndexInFiltered - 1].billNo);
                  }
                }}
                className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold disabled:opacity-40 cursor-pointer studio-transition hover:bg-[var(--surface-2)]"
              >
                <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.8} />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={
                  selectedIndexInFiltered < 0 ||
                  selectedIndexInFiltered >= filteredBills.length - 1
                }
                onClick={() => {
                  if (
                    selectedIndexInFiltered >= 0 &&
                    selectedIndexInFiltered < filteredBills.length - 1
                  ) {
                    setSelectedBillNo(filteredBills[selectedIndexInFiltered + 1].billNo);
                  }
                }}
                className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold disabled:opacity-40 cursor-pointer studio-transition hover:bg-[var(--surface-2)]"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.8} />
              </button>

              <span className="text-xs font-semibold text-[var(--primary-2)] px-2 font-mono-num">
                {selectedBill
                  ? `Bill ${(settings.prefix || '') + selectedBill.billNo} · ${selectedBill.dateDisplay} · ${selectedBill.customer} · ₹ ${formatINR(selectedBill.grandTotal)}`
                  : 'No Bill Selected'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <select
                aria-label="Paper Size"
                value={settings.paper}
                onChange={(e) => updateSettings({ paper: e.target.value as PaperSizeId })}
                className="px-2.5 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium cursor-pointer"
              >
                <option value="letter_land">Letter Landscape (Tally)</option>
                <option value="a4_land">A4 Landscape</option>
                <option value="a4_port">A4 Portrait</option>
                <option value="letter_port">Letter Portrait</option>
              </select>

              <select
                aria-label="Grey Shade Style"
                value={settings.shade}
                onChange={(e) => updateSettings({ shade: e.target.value as ShadeModeId })}
                className="px-2.5 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium cursor-pointer"
              >
                <option value="rows_sgst">Grey Shade: Tally Zebra (Alternating + Tax)</option>
                <option value="sgst_only">Grey Shade: SGST Row Only</option>
                <option value="all_tint">Grey Shade: Tally Zebra + Header/Total</option>
                <option value="none">Grey Shade: Pure White</option>
              </select>

              <select
                aria-label="Preview Zoom"
                value={zoom}
                onChange={(e) => setZoom(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium cursor-pointer"
              >
                <option value="fit">Zoom: Fit</option>
                <option value="0.85">85%</option>
                <option value="1">100%</option>
                <option value="1.2">120%</option>
                <option value="1.4">140%</option>
              </select>

              <button
                type="button"
                disabled={!selectedBill || !isOwner}
                onClick={handleSinglePdfDownload}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--primary-2)] text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap studio-transition hover:brightness-105"
              >
                {!isOwner ? (
                  <Lock className="w-3.5 h-3.5" strokeWidth={1.8} />
                ) : (
                  <Download className="w-3.5 h-3.5" strokeWidth={1.8} />
                )}
                <span>PDF Download</span>
              </button>

              <button
                type="button"
                disabled={!bills.length || !isOwner}
                onClick={() => setActiveTab('bulk')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap studio-transition hover:bg-emerald-600"
              >
                <Archive className="w-3.5 h-3.5" strokeWidth={1.8} />
                <span>Bulk ZIP</span>
              </button>

              <button
                type="button"
                disabled={!selectedBill || !isOwner}
                onClick={handlePrintInvoice}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-700 text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap studio-transition hover:bg-slate-600"
              >
                <Printer className="w-3.5 h-3.5" strokeWidth={1.8} />
                <span>Print</span>
              </button>
            </div>
          </div>

          <div className="no-print">{renderStatus(dlStatus)}</div>

          <div
            className="print-only-stage mt-3 rounded-xl p-5 min-h-[550px] overflow-auto flex flex-col items-center gap-4"
            style={{ background: 'linear-gradient(145deg, #243247, #374861)' }}
          >
            {selectedBill ? (
              <InvoiceSvgRenderer bill={selectedBill} settings={settings} zoom={zoom} />
            ) : (
              <div className="text-slate-200 py-20 px-4 text-center max-w-md leading-relaxed">
                <div className="font-display text-base font-bold mb-1.5">
                  Tally Prime Tax Invoice Preview
                </div>
                <p className="text-xs text-slate-300">
                  {isOwner
                    ? 'Upload your Excel (.xlsx / .csv) workbook on the left, or click "Demo Bill 2001" in the top bar to inspect the invoice layout and export PDFs.'
                    : 'Click "Demo Bill 2001" in the top bar to inspect the live Tally Prime Tax Invoice layout in Demo Preview Mode.'}
                </p>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
