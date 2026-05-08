import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Compact money for stat cards.
 * Examples: 5_432_100_000 → "5.4 mlrd"
 *           800_000_000   → "800 mln"
 *           5_400_000     → "5.4 mln"
 *           500_000       → "500 ming"
 *           50_000        → "50 ming"
 *           5_400         → "5.4 ming"
 *           850           → "850"
 */
export function fmtMoney(value: number): string {
  if (!isFinite(value) || isNaN(value)) return "0";
  const sign = value < 0 ? "−" : "";
  const abs = Math.abs(value);

  if (abs >= 1_000_000_000) {
    const v = abs / 1_000_000_000;
    return sign + (v >= 10 ? v.toFixed(0) : v.toFixed(1)) + " mlrd";
  }
  if (abs >= 1_000_000) {
    const v = abs / 1_000_000;
    return sign + (v >= 10 ? v.toFixed(0) : v.toFixed(1)) + " mln";
  }
  if (abs >= 1_000) {
    const v = abs / 1_000;
    return sign + (v >= 10 ? v.toFixed(0) : v.toFixed(1)) + " ming";
  }
  return sign + Math.round(abs).toString();
}

/**
 * Full number with space thousands-separator for tables (no decimals).
 * Example: 5_000_000 → "5 000 000"
 */
export function fmtFull(value: number): string {
  return Math.round(value).toLocaleString("ru-RU");
}

/**
 * Exact price with 2 decimal places (tiyin).
 * Example: 12345.6 → "12 345,60"
 * Use this everywhere a price/amount must show tiyins.
 */
export function fmtPrice(value: number): string {
  if (!isFinite(value) || isNaN(value)) return "0,00";
  return value.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
