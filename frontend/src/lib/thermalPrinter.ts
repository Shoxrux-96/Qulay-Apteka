/**
 * ESC/POS Thermal Printer via Web Serial API
 * Chrome/Edge da ishlaydi, Firefox da emas.
 * USB termal printer /dev/ttyUSB0 yoki COMx sifatida ko'rinadi.
 */

// ─── ESC/POS byte konstantalar ──────────────────────────────
const ESC = 0x1b;
const GS  = 0x1d;
const LF  = 0x0a;

const CMD = {
  INIT:           [ESC, 0x40],
  ALIGN_LEFT:     [ESC, 0x61, 0x00],
  ALIGN_CENTER:   [ESC, 0x61, 0x01],
  ALIGN_RIGHT:    [ESC, 0x61, 0x02],
  BOLD_ON:        [ESC, 0x45, 0x01],
  BOLD_OFF:       [ESC, 0x45, 0x00],
  DOUBLE_SIZE:    [GS,  0x21, 0x11],  // height + width x2
  TALL_SIZE:      [GS,  0x21, 0x01],  // height x2 only
  NORMAL_SIZE:    [GS,  0x21, 0x00],
  UNDERLINE_ON:   [ESC, 0x2d, 0x01],
  UNDERLINE_OFF:  [ESC, 0x2d, 0x00],
  FEED:           [ESC, 0x64, 0x03],  // feed 3 lines
  CUT_PARTIAL:    [GS,  0x56, 0x42, 0x00],
  // UTF-8 code page (Epson compatible printers)
  UTF8:           [ESC, 0x74, 0x2d],
};

// ─── Matn yordamchi funksiyalar ──────────────────────────────

/** Uzbek spetsial harflarni standart ASCII ga aylantirish */
function sanitize(text: string): string {
  return text
    .replace(/[Oo]ʻ/g, (m) => m[0] + "'")   // O' G'
    .replace(/[Gg]ʻ/g, (m) => m[0] + "'")
    .replace(/ʼ/g, "'")
    .replace(/[Ā-￿]/g, (c) => {             // non-latin1 → transliterate
      const map: Record<string, string> = {
        'ʻ': "'", 'ʼ': "'",
        'Ў': 'U', 'ў': 'u',
        'Қ': 'Q', 'қ': 'q',
        'Ғ': "G'", 'ғ': "g'",
        'Ҳ': 'H', 'ҳ': 'h',
        'Ё': 'Yo', 'ё': 'yo',
      };
      return map[c] ?? c;
    });
}

/** Satrni n belgiga qadar qisqartirish yoki bo'shliq bilan to'ldirish */
function padEnd(s: string, n: number) {
  const clean = sanitize(s);
  return clean.length >= n ? clean.slice(0, n) : clean + ' '.repeat(n - clean.length);
}

/** Chap va o'ng tomonga tekislash, umumiy kenglik = n */
function rowLR(left: string, right: string, n: number): string {
  const l = sanitize(left);
  const r = sanitize(right);
  const gap = n - l.length - r.length;
  return gap <= 0 ? l.slice(0, n - r.length) + r : l + ' '.repeat(gap) + r;
}

/** Markazga tekislash */
function center(s: string, n: number): string {
  const clean = sanitize(s);
  const pad = Math.max(0, Math.floor((n - clean.length) / 2));
  return ' '.repeat(pad) + clean;
}

// ─── Receipt builder ──────────────────────────────────────────

export interface PrintReceiptData {
  receipt_number: string;
  pharmacy_name: string;
  pharmacy_inn?: string | null;
  pharmacy_address?: string | null;
  cashier_name?: string | null;
  customer_name?: string | null;
  payment_method: string;
  total_amount: number;
  items: { name: string; quantity: number; sell_unit: string; unit_price: number; total_price: number }[];
  created_at: string;
}

const PAYMENT_LABELS: Record<string, string> = {
  naqd: 'Naqd pul',
  karta: 'Plastik karta',
  qarz: 'Qarz',
};

function fmtMoney(n: number): string {
  return n.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function buildESCPOS(data: PrintReceiptData, cols = 42): Uint8Array {
  const bytes: number[] = [];
  const push = (...arr: number[][]) => arr.forEach((a) => bytes.push(...a));
  const text = (s: string) => bytes.push(...Array.from(new TextEncoder().encode(sanitize(s))));
  const nl = () => bytes.push(LF);
  const dash = () => { text('-'.repeat(cols)); nl(); };

  const d = new Date(data.created_at);
  const dateStr = d.toLocaleDateString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timeStr = d.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // Init + UTF-8
  push(CMD.INIT, CMD.UTF8);

  // Header
  push(CMD.ALIGN_CENTER, CMD.BOLD_ON, CMD.TALL_SIZE);
  text(data.pharmacy_name || 'DORIXONA'); nl();
  push(CMD.NORMAL_SIZE, CMD.BOLD_OFF);

  if (data.pharmacy_inn) { text(`STIR: ${data.pharmacy_inn}`); nl(); }
  if (data.pharmacy_address) { text(sanitize(data.pharmacy_address).slice(0, cols)); nl(); }

  dash();
  push(CMD.BOLD_ON);
  text(center('FISKAL CHEK', cols)); nl();
  push(CMD.BOLD_OFF);
  dash();

  // Meta
  push(CMD.ALIGN_LEFT);
  text(rowLR('Chek #:', data.receipt_number, cols)); nl();
  text(rowLR('Sana:', dateStr, cols)); nl();
  text(rowLR('Soat:', timeStr, cols)); nl();
  if (data.cashier_name) { text(rowLR('Kassir:', data.cashier_name, cols)); nl(); }
  text(rowLR("To'lov:", PAYMENT_LABELS[data.payment_method] || data.payment_method, cols)); nl();
  dash();

  // Items header
  push(CMD.BOLD_ON);
  text(padEnd('Mahsulot', cols - 12) + padEnd('Jami', 12)); nl();
  push(CMD.BOLD_OFF);
  dash();

  // Items
  data.items.forEach((item) => {
    // Item name (bold, wrapping if needed)
    const name = sanitize(item.name);
    push(CMD.BOLD_ON);
    text(name.slice(0, cols)); nl();
    push(CMD.BOLD_OFF);
    const qtyStr = `  ${item.quantity} ${item.sell_unit} x ${fmtMoney(item.unit_price)} som`;
    const totStr = `${fmtMoney(item.total_price)} som`;
    text(rowLR(qtyStr, totStr, cols)); nl();
  });

  dash();

  // Total
  push(CMD.BOLD_ON, CMD.DOUBLE_SIZE);
  text(center(`JAMI: ${fmtMoney(data.total_amount)} som`, cols)); nl();
  push(CMD.NORMAL_SIZE, CMD.BOLD_OFF);
  dash();

  // Footer
  push(CMD.ALIGN_CENTER);
  text(center('* RAHMAT *', cols)); nl();
  text(center('Chekni saqlang', cols)); nl();

  // Feed + cut
  push(CMD.FEED, CMD.CUT_PARTIAL);

  return new Uint8Array(bytes);
}

// ─── Web Serial API ──────────────────────────────────────────

export interface SerialConfig {
  baudRate: number;
  cols: number; // 32 for 58mm, 42 for 80mm
}

const DEFAULT_CONFIG: SerialConfig = { baudRate: 9600, cols: 42 };

let _port: SerialPort | null = null;
let _config: SerialConfig = DEFAULT_CONFIG;

export function isSerialSupported(): boolean {
  return 'serial' in navigator;
}

/** Saqlangan sozlamalarni yuklash */
export function loadPrinterConfig(): SerialConfig {
  try {
    const raw = localStorage.getItem('thermal_printer_config');
    if (raw) _config = { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return _config;
}

/** Sozlamalarni saqlash */
export function savePrinterConfig(cfg: Partial<SerialConfig>) {
  _config = { ..._config, ...cfg };
  localStorage.setItem('thermal_printer_config', JSON.stringify(_config));
}

/** Printerga ulanish (foydalanuvchi portni tanlaydi) */
export async function connectPrinter(cfg?: Partial<SerialConfig>): Promise<void> {
  if (!isSerialSupported()) throw new Error('Web Serial API bu brauzerda qo\'llab-quvvatlanmaydi');
  if (cfg) savePrinterConfig(cfg);
  loadPrinterConfig();

  _port = await (navigator as any).serial.requestPort();
  await _port!.open({ baudRate: _config.baudRate });
}

/** Ulanish holati */
export function isPrinterConnected(): boolean {
  return !!_port && _port.readable !== null;
}

/** Ulangan portni yopish */
export async function disconnectPrinter(): Promise<void> {
  if (_port) {
    try { await _port.close(); } catch { /* ignore */ }
    _port = null;
  }
}

/** ESC/POS bytes ni printerga yuborish */
async function writePort(data: Uint8Array): Promise<void> {
  if (!_port) throw new Error('Printer ulanmagan');
  const writer = _port.writable!.getWriter();
  try {
    await writer.write(data);
  } finally {
    writer.releaseLock();
  }
}

/** Chekni termal printerga chiqarish */
export async function printReceipt(data: PrintReceiptData): Promise<void> {
  loadPrinterConfig();
  if (!_port) throw new Error('Printer ulanmagan');
  const bytes = buildESCPOS(data, _config.cols);
  await writePort(bytes);
}

/** Ulanish + chop etish */
export async function connectAndPrint(data: PrintReceiptData, cfg?: Partial<SerialConfig>): Promise<void> {
  await connectPrinter(cfg);
  await printReceipt(data);
}
