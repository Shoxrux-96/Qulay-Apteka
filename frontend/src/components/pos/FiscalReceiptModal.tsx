import { useRef, useEffect, useState, useCallback } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { QRCodeSVG } from "qrcode.react";
import { Printer, X, Usb, WifiOff, Settings } from "lucide-react";
import jsPDF from "jspdf";
import {
  isSerialSupported,
  isPrinterConnected,
  connectPrinter,
  disconnectPrinter,
  printReceipt,
  loadPrinterConfig,
  savePrinterConfig,
  type PrintReceiptData,
} from "@/lib/thermalPrinter";
import { useToast } from "@/hooks/use-toast";

export interface ReceiptData {
  receipt_id: string;
  receipt_number: string;
  sale_number: string;
  pharmacy_name: string;
  pharmacy_inn: string | null;
  pharmacy_address: string | null;
  cashier_name: string | null;
  customer_name: string | null;
  payment_method: string;
  total_amount: number;
  items: { name: string; quantity: number; sell_unit: string; unit_price: number; total_price: number }[];
  created_at: string;
}

interface Props {
  receipt: ReceiptData | null;
  onClose: () => void;
}

const PAYMENT_LABELS: Record<string, string> = {
  naqd: "Naqd pul",
  karta: "Plastik karta",
  qarz: "Qarz",
};

function fmt(n: number) {
  return n.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDateTime(iso: string) {
  const d = new Date(iso);
  const date = d.toLocaleDateString("uz-UZ", { day: "2-digit", month: "2-digit", year: "numeric" });
  const time = d.toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return { date, time };
}

const VERIFY_BASE = `${window.location.origin}/receipt`;

function toThermalData(r: ReceiptData): PrintReceiptData {
  return {
    receipt_number: r.receipt_number,
    pharmacy_name: r.pharmacy_name,
    pharmacy_inn: r.pharmacy_inn,
    pharmacy_address: r.pharmacy_address,
    cashier_name: r.cashier_name,
    customer_name: r.customer_name,
    payment_method: r.payment_method,
    total_amount: r.total_amount,
    items: r.items,
    created_at: r.created_at,
  };
}

export default function FiscalReceiptModal({ receipt, onClose }: Props) {
  const { toast } = useToast();
  const printRef = useRef<HTMLDivElement>(null);
  const [connected, setConnected] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [showPrinterSettings, setShowPrinterSettings] = useState(false);
  const cfg = loadPrinterConfig();
  const [baudRate, setBaudRate] = useState(String(cfg.baudRate));
  const [paperWidth, setPaperWidth] = useState<"58" | "80">(cfg.cols === 32 ? "58" : "80");

  useEffect(() => {
    setConnected(isPrinterConnected());
  }, [receipt]);

  // Avtomatik termal chop etish — modal ochilganda printer ulangan bo'lsa
  const autoPrint = useCallback(async (r: ReceiptData) => {
    if (!isPrinterConnected()) return;
    try {
      setPrinting(true);
      await printReceipt(toThermalData(r));
      toast({ title: "Chek printerga yuborildi" });
    } catch (e: any) {
      toast({ title: "Printer xatolik", description: e.message, variant: "destructive" });
      setConnected(false);
    } finally {
      setPrinting(false);
    }
  }, [toast]);

  useEffect(() => {
    if (receipt) autoPrint(receipt);
  }, [receipt?.receipt_id]); // eslint-disable-line

  if (!receipt) return null;

  const { date, time } = fmtDateTime(receipt.created_at);
  const qrUrl = `${VERIFY_BASE}/${receipt.receipt_id}`;

  // ── Ulash tugmasi ──
  const handleConnect = async () => {
    try {
      savePrinterConfig({ baudRate: Number(baudRate), cols: paperWidth === "58" ? 32 : 42 });
      await connectPrinter();
      setConnected(true);
      setShowPrinterSettings(false);
      toast({ title: "Printer ulandi!" });
      await printReceipt(toThermalData(receipt));
    } catch (e: any) {
      toast({ title: "Ulanmadi", description: e.message, variant: "destructive" });
    }
  };

  // ── Qayta chop etish ──
  const handleThermalPrint = async () => {
    try {
      setPrinting(true);
      await printReceipt(toThermalData(receipt));
      toast({ title: "Chek printerga yuborildi" });
    } catch (e: any) {
      toast({ title: "Printer xatolik", description: e.message, variant: "destructive" });
      setConnected(false);
    } finally {
      setPrinting(false);
    }
  };

  const handleDisconnect = async () => {
    await disconnectPrinter();
    setConnected(false);
  };

  // ── Brauzer print (80mm CSS) ──
  const handleBrowserPrint = () => {
    const content = printRef.current;
    if (!content) return;
    const html = `<!DOCTYPE html><html><head><title>Fiskal Chek</title>
      <style>
        @page { size: ${paperWidth}mm auto; margin: 3mm; }
        body { font-family: 'Courier New', monospace; font-size: 10px; width: ${Number(paperWidth) - 8}mm; margin: 0; color: #000; }
        .center { text-align: center; }
        .bold { font-weight: bold; }
        svg { display: block; margin: 0 auto; }
      </style></head><body>${content.innerHTML}</body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank", "width=400,height=700");
    if (win) {
      win.addEventListener("load", () => {
        win.print();
        setTimeout(() => { win.close(); URL.revokeObjectURL(url); }, 500);
      });
    }
  };

  // ── PDF ──
  const handlePDF = () => {
    const doc = new jsPDF({ unit: "mm", format: [Number(paperWidth), 220], orientation: "portrait" });
    doc.setFont("courier", "normal");
    let y = 6;
    const lh = 4.5;
    const pw = Number(paperWidth);
    const margin = 4;
    const printW = pw - margin * 2;

    const c = (text: string, sz = 9) => {
      doc.setFontSize(sz);
      const x = margin + (printW - doc.getTextWidth(text)) / 2;
      doc.text(text, x, y); y += lh;
    };
    const lr = (l: string, r: string, sz = 8) => {
      doc.setFontSize(sz); doc.text(l, margin, y); doc.text(r, pw - margin, y, { align: "right" }); y += lh;
    };
    const line = () => {
      doc.setLineDashPattern([1, 1], 0); doc.line(margin, y - 1, pw - margin, y - 1); y += 1;
    };

    c(receipt.pharmacy_name || "DORIXONA", 11);
    if (receipt.pharmacy_inn) c(`STIR: ${receipt.pharmacy_inn}`, 8);
    if (receipt.pharmacy_address) c(receipt.pharmacy_address, 7);
    line();
    c("FISKAL CHEK", 10);
    line();
    lr("Chek #:", receipt.receipt_number);
    lr("Sana:", date);
    lr("Soat:", time);
    if (receipt.cashier_name) lr("Kassir:", receipt.cashier_name);
    lr("To'lov:", PAYMENT_LABELS[receipt.payment_method] || receipt.payment_method);
    line();
    receipt.items.forEach((item) => {
      doc.setFontSize(8); doc.text(item.name, margin, y); y += lh;
      lr(`  ${item.quantity} ${item.sell_unit} x ${fmt(item.unit_price)} som`, `${fmt(item.total_price)} som`);
    });
    line();
    doc.setFontSize(11); c(`JAMI: ${fmt(receipt.total_amount)} som`, 11);
    line();
    c("* RAHMAT *");

    doc.save(`chek-${receipt.receipt_number}.pdf`);
  };

  return (
    <Dialog open={!!receipt} onOpenChange={onClose}>
      <DialogContent className="max-w-sm p-0 overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center justify-between px-4 py-2 border-b bg-muted/40 flex-wrap gap-2">
          <span className="font-semibold text-sm">Fiskal Chek</span>
          <div className="flex items-center gap-1 flex-wrap">
            {/* Termal printer tugmalar */}
            {isSerialSupported() ? (
              connected ? (
                <>
                  <Button size="sm" onClick={handleThermalPrint} disabled={printing}>
                    <Usb className="w-4 h-4 mr-1" />
                    {printing ? "Chop..." : "Printer"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={handleDisconnect} title="Uzish">
                    <WifiOff className="w-4 h-4" />
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setShowPrinterSettings((v) => !v)}>
                  <Usb className="w-4 h-4 mr-1" /> Printer ulash
                </Button>
              )
            ) : (
              <span className="text-xs text-muted-foreground px-1">Chrome kerak</span>
            )}
            <Button size="sm" variant="outline" onClick={handleBrowserPrint}>
              <Printer className="w-4 h-4 mr-1" /> Chop
            </Button>
            <Button size="sm" variant="outline" onClick={handlePDF}>PDF</Button>
            <Button size="icon" variant="ghost" onClick={onClose}><X className="w-4 h-4" /></Button>
          </div>
        </div>

        {/* Printer ulanish sozlamalari */}
        {showPrinterSettings && (
          <div className="px-4 py-3 border-b bg-yellow-50 space-y-2">
            <p className="text-xs font-medium flex items-center gap-1">
              <Settings className="w-3 h-3" /> Printer sozlamalari
            </p>
            <div className="flex gap-2 items-center">
              <div className="flex-1">
                <label className="text-xs text-muted-foreground">Qog'oz kenglik</label>
                <Select value={paperWidth} onValueChange={(v) => setPaperWidth(v as "58" | "80")}>
                  <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="58" className="text-xs">58 mm</SelectItem>
                    <SelectItem value="80" className="text-xs">80 mm</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1">
                <label className="text-xs text-muted-foreground">Baud rate</label>
                <Select value={baudRate} onValueChange={setBaudRate}>
                  <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["9600", "19200", "38400", "57600", "115200"].map((b) => (
                      <SelectItem key={b} value={b} className="text-xs">{b}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button size="sm" className="mt-4" onClick={handleConnect}>Ulash</Button>
            </div>
            <p className="text-xs text-muted-foreground">
              USB printer ulangandan keyin "Ulash" tugmasini bosing va portni tanlang
            </p>
          </div>
        )}

        {/* Chek ko'rinishi */}
        <div className="overflow-y-auto max-h-[75vh] p-4 bg-gray-50">
          <div
            ref={printRef}
            style={{ fontFamily: "'Courier New', monospace", fontSize: 11, maxWidth: 288, background: "#fff", padding: 12, margin: "0 auto", boxShadow: "0 1px 4px rgba(0,0,0,0.1)" }}
          >
            <div style={{ textAlign: "center", fontWeight: "bold", fontSize: 14 }}>
              {receipt.pharmacy_name || "DORIXONA"}
            </div>
            {receipt.pharmacy_inn && (
              <div style={{ textAlign: "center", fontSize: 10 }}>STIR: {receipt.pharmacy_inn}</div>
            )}
            {receipt.pharmacy_address && (
              <div style={{ textAlign: "center", fontSize: 9, color: "#555" }}>{receipt.pharmacy_address}</div>
            )}

            <div style={{ borderTop: "1px dashed #999", margin: "6px 0" }} />
            <div style={{ textAlign: "center", fontWeight: "bold", fontSize: 13 }}>FISKAL CHEK</div>
            <div style={{ borderTop: "1px dashed #999", margin: "6px 0" }} />

            {[
              ["Chek #", receipt.receipt_number],
              ["Sana", date],
              ["Soat", time],
              receipt.cashier_name ? ["Kassir", receipt.cashier_name] : null,
              ["To'lov", PAYMENT_LABELS[receipt.payment_method] || receipt.payment_method],
            ].filter(Boolean).map(([k, v]: any) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 1 }}>
                <span style={{ color: "#555" }}>{k}:</span>
                <span style={{ fontWeight: "bold" }}>{v}</span>
              </div>
            ))}

            <div style={{ borderTop: "1px dashed #999", margin: "6px 0" }} />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, fontWeight: "bold", marginBottom: 3 }}>
              <span>Mahsulot</span><span>Jami</span>
            </div>
            <div style={{ borderTop: "1px dashed #999", marginBottom: 6 }} />

            {receipt.items.map((item, i) => (
              <div key={i} style={{ marginBottom: 5 }}>
                <div style={{ fontWeight: "bold", fontSize: 11 }}>{item.name}</div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#444" }}>
                  <span>{item.quantity} {item.sell_unit} × {fmt(item.unit_price)} so'm</span>
                  <span style={{ fontWeight: "bold", color: "#000" }}>{fmt(item.total_price)} so'm</span>
                </div>
              </div>
            ))}

            <div style={{ borderTop: "1px dashed #999", margin: "6px 0" }} />
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold", fontSize: 14 }}>
              <span>JAMI:</span>
              <span>{fmt(receipt.total_amount)} so'm</span>
            </div>
            <div style={{ borderTop: "1px dashed #999", margin: "8px 0" }} />

            <div style={{ textAlign: "center" }}>
              <QRCodeSVG value={qrUrl} size={90} />
              <div style={{ fontSize: 9, marginTop: 3, color: "#777" }}>Chekni tekshirish uchun skanerlang</div>
            </div>

            <div style={{ textAlign: "center", fontWeight: "bold", marginTop: 8, fontSize: 12 }}>* RAHMAT *</div>
            <div style={{ textAlign: "center", fontSize: 9, color: "#777" }}>Chekni saqlang</div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
