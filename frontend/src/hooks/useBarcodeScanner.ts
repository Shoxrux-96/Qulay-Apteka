/**
 * useBarcodeScanner — USB/Bluetooth/WiFi 2D barcode scanner hook
 *
 * Skanerlar klaviatura kabi ishlaydi (HID keyboard emulation):
 * - Barcha belgilarni juda tez (<50ms oralig'da) yuboradi
 * - Oxirida Enter bosadi
 *
 * Inson yozuvi (>100ms oralig'da) dan farqlash uchun timing ishlatiladi.
 * Input elementida focus bo'lsa ham to'g'ri ishlaydi.
 */

import { useEffect, useRef, useCallback } from "react";

export interface BarcodeScannerOptions {
  /** Hook ishlash holati (default: true) */
  enabled?: boolean;
  /** Belgilar orasidagi maksimal vaqt ms (scanner = <50ms, human = >100ms) */
  scannerThreshold?: number;
  /** Barcode minimal uzunligi */
  minLength?: number;
  /** Buffer tozalanishini kutish vaqti ms */
  flushTimeout?: number;
  /** Agar true bo'lsa, scan paytida focused inputga char kirmasligi uchun preventDefault */
  interceptInput?: boolean;
}

export function useBarcodeScanner(
  onScan: (code: string) => void,
  options: BarcodeScannerOptions = {},
) {
  const {
    enabled = true,
    scannerThreshold = 50,
    minLength = 4,
    flushTimeout = 120,
    interceptInput = true,
  } = options;

  const bufferRef      = useRef("");
  const lastTimeRef    = useRef(0);
  const isScannerRef   = useRef(false);  // hozir scanner bosayotganmi
  const timerRef       = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onScanRef      = useRef(onScan);
  onScanRef.current    = onScan;

  const flush = useCallback(() => {
    const buf = bufferRef.current.trim();
    if (isScannerRef.current && buf.length >= minLength) {
      onScanRef.current(buf);
    }
    bufferRef.current  = "";
    isScannerRef.current = false;
  }, [minLength]);

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const now   = Date.now();
      const gap   = now - lastTimeRef.current;
      lastTimeRef.current = now;

      const target   = e.target as HTMLElement;
      const inInput  = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";

      // ── Enter: flush buffer ──────────────────────────────────────
      if (e.key === "Enter") {
        if (isScannerRef.current && bufferRef.current.trim().length >= minLength) {
          e.preventDefault();
          e.stopPropagation();
          if (timerRef.current) clearTimeout(timerRef.current);
          flush();
        } else {
          // Human pressed Enter — reset buffer, don't intercept
          bufferRef.current   = "";
          isScannerRef.current = false;
        }
        return;
      }

      // ── Printable char only ──────────────────────────────────────
      if (e.key.length !== 1) return;

      // Timing based detection
      if (gap < scannerThreshold) {
        // Fast = scanner burst — 2nd+ char
        isScannerRef.current = true;
        if (interceptInput && inInput) {
          // Prevent char from being typed into focused input
          e.preventDefault();
          e.stopPropagation();
        }
        bufferRef.current += e.key;
      } else {
        // Slow keystroke
        if (isScannerRef.current) {
          // Previous chars were fast, this one is slow:
          // Could be end of burst (before Enter arrives).
          // Keep scanner mode but add char.
          if (interceptInput && inInput) {
            e.preventDefault();
            e.stopPropagation();
          }
          bufferRef.current += e.key;
        } else {
          // Normal human keystroke — this is the FIRST char (could be scanner start)
          // Don't intercept, let it go to input. Start buffer fresh.
          bufferRef.current  = e.key;
          isScannerRef.current = false;
        }
      }

      // Reset flush timer
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        flush();
      }, flushTimeout);
    };

    window.addEventListener("keydown", onKeyDown, true); // capture phase
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [enabled, scannerThreshold, minLength, flushTimeout, interceptInput, flush]);
}
