/**
 * Universal barcode/QR parser for medicine & prescription data.
 * Supports: GS1-128, GS1 QR, EAN-13/8, JSON, DMED e-prescription, plain text.
 */

export interface ParsedMedicine {
  barcode?: string;
  name?: string;
  generic_name?: string;
  manufacturer?: string;
  manufacturer_country?: string;
  batch_number?: string;
  expire_date?: string;   // ISO date "YYYY-MM-DD"
  production_date?: string;
  best_before_date?: string;
  serial_number?: string;
  storage_temperature?: string;
  price?: number;
  description?: string;
  inn?: string;
  category?: string;
}

export interface ParsedPrescription {
  isPrescription: true;
  raw: string;
  // Known DMED / structured fields
  prescriptionId?: string;
  patientName?: string;
  patientBirthDate?: string;
  patientPassport?: string;
  doctorName?: string;
  doctorLicense?: string;
  clinicName?: string;
  issueDate?: string;
  validUntil?: string;
  diagnosis?: string;
  medications?: {
    name: string;
    dosage?: string;
    quantity?: string;
    instructions?: string;
    form?: string;
  }[];
  // Any extra key-value pairs not recognised above
  extra?: Record<string, string>;
}

export type ParseResult =
  | { type: "medicine"; data: ParsedMedicine }
  | { type: "prescription"; data: ParsedPrescription }
  | { type: "barcode"; barcode: string }
  | { type: "unknown"; raw: string };

// ─── GS1 Application Identifier parser ────────────────────────────────────────

const GS1_AI_LENGTHS: Record<string, number> = {
  "00": 18, "01": 14, "02": 14, "10": -1, "11": 6,
  "13": 6, "15": 6, "17": 6, "20": 2, "21": -1,
  "22": -1, "30": -1, "37": -1,
  "240": -1, "241": -1, "250": -1, "251": -1,
  "253": -1, "254": -1, "255": -1,
  "310": 6, "311": 6, "3100": 6,
  "400": -1, "401": -1, "402": 17, "403": -1,
  "410": 13, "411": 13, "412": 13, "413": 13, "414": 13, "415": 13, "416": 13, "417": 13,
  "420": -1, "421": -1, "422": 3, "423": -1, "424": 3, "425": -1, "426": 3,
  "7003": -1, "7004": 4, "7005": -1, "7006": 6, "7007": -1, "7008": -1,
  "7009": -1, "7010": -1, "7020": -1, "7021": -1, "7022": -1, "7023": -1,
  "710": -1, "711": -1, "712": -1, "713": -1, "714": -1, "715": -1,
  "8001": 14, "8002": -1, "8003": -1, "8004": -1, "8005": 6, "8006": 18,
  "8007": -1, "8008": -1, "8009": -1, "8010": -1, "8011": -1, "8012": -1,
  "8013": -1, "8017": 18, "8018": 18, "8019": -1, "8020": -1,
  "8026": 18, "8110": -1, "8111": 4, "8112": -1, "8200": -1,
  "90": -1, "91": -1, "92": -1, "93": -1, "94": -1, "95": -1, "96": -1, "97": -1, "98": -1, "99": -1,
};

const FNC1 = "\x1D"; // GS1 separator

function parseGS1(raw: string): Record<string, string> | null {
  // Strip common GS1 prefixes
  let s = raw;
  const upper = s.toUpperCase();
  if (upper.startsWith("]C1") || upper.startsWith("]D2") || upper.startsWith("]Q3") || 
      upper.startsWith("]E0") || upper.startsWith("]J1")) {
    s = s.slice(3);
  } 

  const result: Record<string, string> = {};
  let i = 0;

  while (i < s.length) {
    // Skip FNC1 separators
    if (s[i] === FNC1) { i++; continue; }

    // Try AIs from length 4 down to 2
    let matched = false;
    for (const aiLen of [4, 3, 2]) {
      const ai = s.slice(i, i + aiLen);
      if (!(ai in GS1_AI_LENGTHS)) continue;
      const valLen = GS1_AI_LENGTHS[ai];
      i += aiLen;
      if (valLen > 0) {
        result[ai] = s.slice(i, i + valLen);
        i += valLen;
      } else {
        // Variable length — read until FNC1 or end
        const end = s.indexOf(FNC1, i);
        result[ai] = end === -1 ? s.slice(i) : s.slice(i, end);
        i = end === -1 ? s.length : end;
      }
      matched = true;
      break;
    }
    if (!matched) i++; // unknown char, skip
  }

  return Object.keys(result).length ? result : null;
}

function gs1ExpiryToISO(yymmdd: string): string {
  if (yymmdd.length !== 6) return "";
  const yy = yymmdd.slice(0, 2);
  const mm = yymmdd.slice(2, 4);
  const dd = yymmdd.slice(4, 6);
  const year = parseInt(yy) >= 50 ? `19${yy}` : `20${yy}`;
  const day = dd === "00" ? "01" : dd;
  return `${year}-${mm}-${day}`;
}

function medicineFromGS1(gs1: Record<string, string>): ParsedMedicine {
  const med: ParsedMedicine = {};
  if (gs1["01"]) med.barcode = gs1["01"];
  if (gs1["10"]) med.batch_number = gs1["10"];
  if (gs1["17"]) med.expire_date = gs1ExpiryToISO(gs1["17"]);
  if (gs1["11"]) med.production_date = gs1ExpiryToISO(gs1["11"]);
  if (gs1["15"]) med.best_before_date = gs1ExpiryToISO(gs1["15"]);
  if (gs1["21"]) med.serial_number = gs1["21"];
  if (gs1["240"]) med.name = gs1["240"];
  if (gs1["711"]) med.inn = gs1["711"];
  return med;
}

// ─── DMED / prescription detection ────────────────────────────────────────────

const PRESCRIPTION_KEYS = [
  "prescriptionId", "prescription_id", "retsept_id",
  "patientName", "patient_name", "bemor_ismi", "bemor",
  "doctorName", "doctor_name", "shifokor",
  "medications", "dorilar", "prescribedMedications",
  "diagnosis", "tashxis",
  "issueDate", "issue_date", "berilgan_sana",
];

const PRESCRIPTION_KV_MARKERS = [
  "RETSEPT", "PRESCRIPTION", "SHIFOKOR", "BEMOR", "TASHXIS",
  "DORI", "MUDDAT", "DOZAJ", "DIAGNOZ",
];

function parsePrescriptionFromJSON(obj: Record<string, unknown>): ParsedPrescription | null {
  const keys = Object.keys(obj);
  const hasPresKey = keys.some(k => PRESCRIPTION_KEYS.includes(k));
  if (!hasPresKey) return null;

  const meds = (obj.medications || obj.dorilar || obj.prescribedMedications) as any[];

  return {
    isPrescription: true,
    raw: JSON.stringify(obj, null, 2),
    prescriptionId: str(obj.prescriptionId || obj.prescription_id || obj.retsept_id),
    patientName: str(obj.patientName || obj.patient_name || obj.bemor_ismi || obj.bemor),
    patientBirthDate: str(obj.patientBirthDate || obj.birth_date || obj.tug_ilgan_sana),
    patientPassport: str(obj.patientPassport || obj.passport || obj.pasport),
    doctorName: str(obj.doctorName || obj.doctor_name || obj.shifokor),
    doctorLicense: str(obj.doctorLicense || obj.doctor_license),
    clinicName: str(obj.clinicName || obj.clinic || obj.shifoxona),
    issueDate: str(obj.issueDate || obj.issue_date || obj.berilgan_sana),
    validUntil: str(obj.validUntil || obj.valid_until || obj.amal_qilish_muddati),
    diagnosis: str(obj.diagnosis || obj.tashxis || obj.diagnoz),
    medications: Array.isArray(meds) ? meds.map((m: any) => ({
      name: str(m.name || m.dori_nomi || m.nomi || m.drug_name),
      dosage: str(m.dosage || m.dozaj || m.dose),
      quantity: str(m.quantity || m.miqdor || m.amount || m.qty),
      instructions: str(m.instructions || m.ko_rsatma || m.instruction || m.direction),
      form: str(m.form || m.shakl || m.drug_form),
    })) : undefined,
  };
}

function parsePrescriptionFromKV(raw: string): ParsedPrescription | null {
  const upper = raw.toUpperCase();
  const hasMarker = PRESCRIPTION_KV_MARKERS.some(m => upper.includes(m));
  if (!hasMarker) return null;

  // Parse "KEY: value" or "KEY=value" pairs
  const extra: Record<string, string> = {};
  const lines = raw.split(/[\n|;,]+/).map(l => l.trim()).filter(Boolean);
  const result: ParsedPrescription = { isPrescription: true, raw, extra };

  for (const line of lines) {
    const sep = line.includes(":") ? ":" : line.includes("=") ? "=" : null;
    if (!sep) continue;
    const idx = line.indexOf(sep);
    const key = line.slice(0, idx).trim().toLowerCase().replace(/\s+/g, "_");
    const val = line.slice(idx + 1).trim();

    if (!val) continue;

    if (key.includes("retsept") || key.includes("prescription_id")) result.prescriptionId = val;
    else if (key.includes("bemor") || key.includes("patient")) result.patientName = val;
    else if (key.includes("shifokor") || key.includes("doctor")) result.doctorName = val;
    else if (key.includes("shifoxona") || key.includes("clinic")) result.clinicName = val;
    else if (key.includes("sana") || key.includes("date")) result.issueDate = val;
    else if (key.includes("tashxis") || key.includes("diagnoz") || key.includes("diagnosis")) result.diagnosis = val;
    else if (key.includes("muddat") || key.includes("valid")) result.validUntil = val;
    else extra[key] = val;
  }

  return Object.keys(result).length > 3 ? result : null;
}

// ─── URL prescription (DMED link) ─────────────────────────────────────────────

function parseDmedUrl(raw: string): ParsedPrescription | null {
  try {
    const url = new URL(raw);
    // DMED portal domains
    const isDmed = ["dmed.uz", "emr.uz", "its.uz", "aisberg.uz", "sfx.uz"].some(d => url.hostname.includes(d));
    if (!isDmed && !url.pathname.includes("prescription") && !url.pathname.includes("retsept")) return null;

    const params: Record<string, string> = {};
    url.searchParams.forEach((v, k) => { params[k] = v; });

    return {
      isPrescription: true,
      raw,
      prescriptionId: params.id || params.prescriptionId || params.retseptId || url.pathname.split("/").pop(),
      extra: { url: raw, ...params },
    };
  } catch {
    return null;
  }
}

// ─── Helper ───────────────────────────────────────────────────────────────────

function str(v: unknown): string | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  return String(v);
}

function isLikelyBarcode(raw: string): boolean {
  // EAN-8 (8 digits) or EAN-13 (13 digits) or UPC-A (12 digits)
  return /^\d{8}$/.test(raw) || /^\d{12,14}$/.test(raw);
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function parseBarcode(raw: string): ParseResult {
  const trimmed = raw.trim();
  if (!trimmed) return { type: "unknown", raw: trimmed };

  // 1. Try JSON
  try {
    const obj = JSON.parse(trimmed);
    if (obj && typeof obj === "object") {
      // Check if it's a prescription
      const pres = parsePrescriptionFromJSON(obj as Record<string, unknown>);
      if (pres) return { type: "prescription", data: pres };

      // Otherwise treat as medicine data
      const med: ParsedMedicine = {
        barcode: str(obj.barcode || obj.shtrix_kod || obj.gtin),
        name: str(obj.name || obj.product_name || obj.dori_nomi || obj.nom),
        generic_name: str(obj.generic_name || obj.generik_nomi || obj.inn_name),
        manufacturer: str(obj.manufacturer || obj.ishlab_chiqaruvchi || obj.zavod || obj.producer),
        manufacturer_country: str(obj.manufacturer_country || obj.country || obj.davlat),
        batch_number: str(obj.batch_number || obj.lot || obj.batch || obj.seria),
        expire_date: str(obj.expire_date || obj.expiry || obj.yaroqlilik_muddati),
        serial_number: str(obj.serial_number || obj.serial),
        storage_temperature: str(obj.storage_temperature || obj.harorat || obj.temperature),
        price: obj.price !== undefined ? Number(obj.price) : undefined,
        description: str(obj.description || obj.tavsif),
        inn: str(obj.inn),
        category: str(obj.category || obj.kategoriya),
      };
      return { type: "medicine", data: med };
    }
  } catch { /* not JSON */ }

  // 2. Try URL (possible DMED link)
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    const pres = parseDmedUrl(trimmed);
    if (pres) return { type: "prescription", data: pres };
    // Unknown URL — show as raw
    return { type: "unknown", raw: trimmed };
  }

  // 3. Try GS1 parsing (has AIs or FNC1)
  const hasGS1Markers = trimmed.includes(FNC1) || trimmed.startsWith("]C1") ||
    trimmed.startsWith("]d2") || trimmed.startsWith("]Q3") || trimmed.startsWith("]e0");
  if (hasGS1Markers) {
    const gs1 = parseGS1(trimmed);
    if (gs1 && Object.keys(gs1).length) {
      return { type: "medicine", data: medicineFromGS1(gs1) };
    }
  }

  // 4. Check for structured GS1 without prefix (e.g. 01GTIN10BATCH17EXPIRY)
  // Only if it starts with known AI sequences
  if (/^(01|02|10|21|17|00)\d/.test(trimmed) && trimmed.length > 14) {
    const gs1 = parseGS1(trimmed);
    if (gs1 && Object.keys(gs1).length) {
      return { type: "medicine", data: medicineFromGS1(gs1) };
    }
  }

  // 5. Try key-value prescription format
  if (trimmed.includes("\n") || trimmed.includes("|") || trimmed.includes(";")) {
    const pres = parsePrescriptionFromKV(trimmed);
    if (pres) return { type: "prescription", data: pres };
  }

  // 6. Pure numeric — likely EAN/barcode
  if (/^\d+$/.test(trimmed) && trimmed.length >= 8) {
    return { type: "barcode", barcode: trimmed };
  }

  // 7. Alphanumeric short code — treat as barcode
  if (trimmed.length <= 50 && /^[\w\-.]+$/.test(trimmed)) {
    return { type: "barcode", barcode: trimmed };
  }

  // 8. Fallback — unknown, show raw
  return { type: "unknown", raw: trimmed };
}

/** Format expiry date from various input formats to YYYY-MM-DD */
export function normalizeExpiry(raw: string): string {
  if (!raw) return "";
  // YYMMDD (GS1)
  if (/^\d{6}$/.test(raw)) return gs1ExpiryToISO(raw);
  // DDMMYYYY or DD.MM.YYYY
  if (/^\d{2}[.\-/]\d{2}[.\-/]\d{4}$/.test(raw)) {
    const [d, m, y] = raw.split(/[.\-/]/);
    return `${y}-${m}-${d}`;
  }
  // MMYYYY
  if (/^\d{2}\/\d{4}$/.test(raw)) {
    const [m, y] = raw.split("/");
    return `${y}-${m}-01`;
  }
  // Already ISO
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return raw;
}
