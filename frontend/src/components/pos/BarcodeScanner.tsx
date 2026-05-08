import { useEffect, useRef, useState, useCallback } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScanLine, Camera, CameraOff, Search, Usb, Bluetooth, Wifi, FileText, X } from "lucide-react";
import { parseBarcode, type ParsedPrescription } from "@/lib/barcodeParser";
import { useBarcodeScanner } from "@/hooks/useBarcodeScanner";

interface BarcodeScannerProps {
  onScan: (code: string) => void;
}

const PrescriptionCard = ({ data, onClose }: { data: ParsedPrescription; onClose: () => void }) => (
  <div className="rounded-lg border border-blue-200 bg-blue-50 dark:bg-blue-950/30 dark:border-blue-800 p-3 space-y-2 text-sm">
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2 text-blue-700 dark:text-blue-400 font-semibold">
        <FileText className="w-4 h-4" />
        <span>Elektron Retsept (DMED)</span>
      </div>
      <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
        <X className="w-4 h-4" />
      </button>
    </div>

    <div className="space-y-1.5">
      {data.prescriptionId && (
        <Row label="Retsept #" value={data.prescriptionId} />
      )}
      {data.patientName && (
        <Row label="Bemor" value={data.patientName} />
      )}
      {data.patientBirthDate && (
        <Row label="Tug'ilgan sana" value={data.patientBirthDate} />
      )}
      {data.patientPassport && (
        <Row label="Pasport" value={data.patientPassport} />
      )}
      {data.doctorName && (
        <Row label="Shifokor" value={data.doctorName} />
      )}
      {data.doctorLicense && (
        <Row label="Litsenziya" value={data.doctorLicense} />
      )}
      {data.clinicName && (
        <Row label="Shifoxona" value={data.clinicName} />
      )}
      {data.diagnosis && (
        <Row label="Tashxis" value={data.diagnosis} />
      )}
      {data.issueDate && (
        <Row label="Berilgan sana" value={data.issueDate} />
      )}
      {data.validUntil && (
        <Row label="Amal qilish muddati" value={data.validUntil} />
      )}

      {/* Medications */}
      {data.medications && data.medications.length > 0 && (
        <div className="pt-1">
          <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 uppercase tracking-wide mb-1.5">
            Tayinlangan dorilar
          </p>
          <div className="space-y-1.5">
            {data.medications.map((med, i) => (
              <div key={i} className="rounded bg-white dark:bg-blue-900/30 border border-blue-100 dark:border-blue-800 px-2.5 py-1.5">
                {med.name && <p className="font-medium">{med.name}</p>}
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground mt-0.5">
                  {med.form && <span>Shakl: {med.form}</span>}
                  {med.dosage && <span>Dozaj: {med.dosage}</span>}
                  {med.quantity && <span>Miqdor: {med.quantity}</span>}
                  {med.instructions && <span className="w-full">{med.instructions}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Extra fields */}
      {data.extra && Object.keys(data.extra).length > 0 && (
        <div className="pt-1 border-t border-blue-100 dark:border-blue-800">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-1">
            Qo'shimcha ma'lumotlar
          </p>
          {Object.entries(data.extra).map(([k, v]) => (
            <Row key={k} label={k} value={v} />
          ))}
        </div>
      )}

      {/* Raw data fallback if nothing parsed */}
      {!data.patientName && !data.prescriptionId && !data.medications && (
        <div>
          <p className="text-[11px] font-medium text-muted-foreground mb-1">QR kod ma'lumotlari:</p>
          <pre className="text-[10px] bg-white dark:bg-blue-900/20 rounded p-2 overflow-x-auto whitespace-pre-wrap break-all border border-blue-100">
            {data.raw}
          </pre>
        </div>
      )}
    </div>
  </div>
);

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex gap-1.5">
    <span className="text-[11px] text-muted-foreground shrink-0 w-32">{label}:</span>
    <span className="text-[11px] font-medium break-all">{value}</span>
  </div>
);

const BarcodeScanner = ({ onScan }: BarcodeScannerProps) => {
  const [isScanning, setIsScanning] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [lastScanned, setLastScanned] = useState("");
  const [hardwareConnected, setHardwareConnected] = useState(false);
  const [prescription, setPrescription] = useState<ParsedPrescription | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleRawScan = useCallback((rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) return;
    setLastScanned(trimmed);
    setHardwareConnected(true);
    const result = parseBarcode(trimmed);
    if (result.type === "prescription") {
      setPrescription(result.data);
      onScan(trimmed);
      return;
    }
    setPrescription(null);
    onScan(trimmed);
  }, [onScan]);

  // USB/Bluetooth/WiFi scanner — timing-based detection, input focused bo'lsa ham ishlaydi
  useBarcodeScanner(handleRawScan, { enabled: true, minLength: 3, interceptInput: true });

  const startScanner = async () => {
    try {
      const scanner = new Html5Qrcode("qr-reader");
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 150 } },
        (decodedText) => {
          handleRawScan(decodedText);
        },
        () => {}
      );
      setIsScanning(true);
    } catch (err) {
      console.error("Scanner error:", err);
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current?.isScanning) {
      await scannerRef.current.stop();
      scannerRef.current.clear();
    }
    setIsScanning(false);
  };

  useEffect(() => {
    return () => {
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const handleManualSubmit = () => {
    if (manualCode.trim()) {
      handleRawScan(manualCode.trim());
      setManualCode("");
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex-1 flex flex-col">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ScanLine className="w-4 h-4" /> Skaner
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col gap-3">
          {/* Hardware scanner status */}
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant={hardwareConnected ? "default" : "secondary"} className="text-[10px] gap-1">
              <Usb className="w-3 h-3" /> USB
            </Badge>
            <Badge variant="secondary" className="text-[10px] gap-1">
              <Bluetooth className="w-3 h-3" /> Bluetooth
            </Badge>
            <Badge variant="secondary" className="text-[10px] gap-1">
              <Wifi className="w-3 h-3" /> WiFi
            </Badge>
            <span className="text-[10px] text-muted-foreground ml-auto">
              Skaner avtomatik aniqlanadi
            </span>
          </div>

          {/* Last scanned indicator */}
          {lastScanned && (
            <div className="text-xs bg-muted rounded-md px-2 py-1.5 truncate">
              <span className="text-muted-foreground">Oxirgi: </span>
              <span className="font-mono font-medium">{lastScanned.slice(0, 60)}{lastScanned.length > 60 ? "…" : ""}</span>
            </div>
          )}

          {/* Camera scanner area */}
          <div className="relative rounded-lg overflow-hidden bg-muted aspect-video flex items-center justify-center">
            <div id="qr-reader" ref={containerRef} className="w-full" />
            {!isScanning && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted">
                <ScanLine className="w-10 h-10 text-muted-foreground" />
                <p className="text-[11px] text-muted-foreground text-center px-2">
                  USB skaner ulang yoki kamerani yoqing
                </p>
              </div>
            )}
          </div>

          <Button
            variant={isScanning ? "destructive" : "outline"}
            size="sm"
            onClick={isScanning ? stopScanner : startScanner}
          >
            {isScanning ? (
              <><CameraOff className="w-3 h-3 mr-1" /> Kamerani o'chirish</>
            ) : (
              <><Camera className="w-3 h-3 mr-1" /> Kamera bilan skanerlash</>
            )}
          </Button>

          {/* Manual barcode input */}
          <div className="space-y-1.5">
            <p className="text-[11px] text-muted-foreground font-medium">Qo'lda kiritish</p>
            <div className="flex gap-2">
              <Input
                placeholder="Shtrix-kod, QR kod yoki dori nomi..."
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleManualSubmit()}
                className="flex-1 h-8 text-sm"
              />
              <Button size="icon" className="h-8 w-8" onClick={handleManualSubmit} disabled={!manualCode.trim()}>
                <Search className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Prescription display — below the scanner card */}
      {prescription && (
        <PrescriptionCard data={prescription} onClose={() => setPrescription(null)} />
      )}
    </div>
  );
};

export default BarcodeScanner;
