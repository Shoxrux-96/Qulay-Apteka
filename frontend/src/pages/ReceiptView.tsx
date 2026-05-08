import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "@/lib/api";
import { QRCodeSVG } from "qrcode.react";

function fmt(n: number) {
  return n.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const PAYMENT_LABELS: Record<string, string> = {
  naqd: "Naqd pul",
  karta: "Plastik karta",
  qarz: "Qarz",
};

export default function ReceiptView() {
  const { id } = useParams<{ id: string }>();
  const [receipt, setReceipt] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    api.get(`/receipts/${id}`)
      .then((data) => setReceipt(data))
      .catch(() => setError("Chek topilmadi yoki muddati o'tgan"));
  }, [id]);

  if (error) return (
    <div className="min-h-screen flex items-center justify-center text-destructive text-lg">{error}</div>
  );
  if (!receipt) return (
    <div className="min-h-screen flex items-center justify-center text-muted-foreground">Yuklanmoqda...</div>
  );

  const d = new Date(receipt.created_at);
  const date = d.toLocaleDateString("uz-UZ", { day: "2-digit", month: "2-digit", year: "numeric" });
  const time = d.toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const qrUrl = `${window.location.origin}/receipt/${receipt.id}`;

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div style={{ fontFamily: "'Courier New', monospace", maxWidth: 320, width: "100%", background: "#fff", padding: 16, borderRadius: 8, boxShadow: "0 2px 12px rgba(0,0,0,0.10)" }}>
        <div style={{ textAlign: "center", fontWeight: "bold", fontSize: 16 }}>
          {receipt.pharmacy_name || "DORIXONA"}
        </div>
        {receipt.pharmacy_inn && (
          <div style={{ textAlign: "center", fontSize: 11 }}>STIR: {receipt.pharmacy_inn}</div>
        )}
        {receipt.pharmacy_address && (
          <div style={{ textAlign: "center", fontSize: 10, color: "#555" }}>{receipt.pharmacy_address}</div>
        )}

        <div style={{ borderTop: "1px dashed #999", margin: "8px 0" }} />
        <div style={{ textAlign: "center", fontWeight: "bold", fontSize: 14 }}>FISKAL CHEK</div>
        <div style={{ textAlign: "center", fontSize: 10, color: "green", marginBottom: 4 }}>✓ Tasdiqlangan</div>
        <div style={{ borderTop: "1px dashed #999", margin: "8px 0" }} />

        {[
          ["Chek №", receipt.receipt_number],
          ["Sana", date],
          ["Soat", time],
          receipt.cashier_name ? ["Kassir", receipt.cashier_name] : null,
          ["To'lov", PAYMENT_LABELS[receipt.payment_method] || receipt.payment_method],
        ].filter(Boolean).map(([k, v]: any) => (
          <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 2 }}>
            <span style={{ color: "#555" }}>{k}:</span>
            <span style={{ fontWeight: "bold" }}>{v}</span>
          </div>
        ))}

        <div style={{ borderTop: "1px dashed #999", margin: "8px 0" }} />

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: "bold", marginBottom: 4 }}>
          <span>Mahsulot</span><span>Jami</span>
        </div>
        <div style={{ borderTop: "1px dashed #999", margin: "4px 0 8px" }} />

        {receipt.items?.map((item: any, i: number) => (
          <div key={i} style={{ marginBottom: 6 }}>
            <div style={{ fontSize: 12, fontWeight: "bold" }}>{item.name}</div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
              <span style={{ color: "#555" }}>
                {item.quantity} {item.sell_unit} × {fmt(item.unit_price)} so'm
              </span>
              <span>{fmt(item.total_price)} so'm</span>
            </div>
          </div>
        ))}

        <div style={{ borderTop: "1px dashed #999", margin: "8px 0" }} />
        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold", fontSize: 15 }}>
          <span>JAMI:</span>
          <span>{fmt(receipt.total_amount)} so'm</span>
        </div>
        <div style={{ borderTop: "1px dashed #999", margin: "8px 0" }} />

        <div style={{ textAlign: "center", marginTop: 8 }}>
          <QRCodeSVG value={qrUrl} size={90} />
          <div style={{ fontSize: 9, marginTop: 4, color: "#777" }}>Chek raqami: {receipt.receipt_number}</div>
        </div>

        <div style={{ textAlign: "center", fontWeight: "bold", marginTop: 10 }}>* RAHMAT *</div>
      </div>
    </div>
  );
}
