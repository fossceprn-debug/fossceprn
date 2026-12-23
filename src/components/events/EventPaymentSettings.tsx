import { useState } from "react";
import { IndianRupee, Loader2, QrCode, Upload, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { compressImageFile } from "@/lib/imageCompression";
import { uploadStorageFile } from "@/lib/adminService";

interface EventPaymentSettingsProps {
  enabled: boolean;
  fee: string;
  upiId: string;
  qrUrl: string;
  onChange: (updates: {
    payment_enabled?: boolean;
    registration_fee?: string;
    payment_upi_id?: string;
    payment_qr_url?: string;
  }) => void;
}

export function EventPaymentSettings({
  enabled,
  fee,
  upiId,
  qrUrl,
  onChange,
}: EventPaymentSettingsProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const handleQrUpload = async (file?: File) => {
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      const compressed = await compressImageFile(file, {
        targetKb: 120,
        maxWidth: 1024,
        maxHeight: 1024,
      });
      const url = await uploadStorageFile("event-images", compressed, "payment-qr");
      onChange({ payment_qr_url: url });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the payment QR code.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-secondary/30 p-4 space-y-3">
      <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onChange({ payment_enabled: e.target.checked })}
          className="h-4 w-4 rounded border-border accent-primary"
        />
        <IndianRupee className="h-4 w-4 text-primary" />
        <span>Paid event</span>
      </label>

      {enabled && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Registration fee (₹) *</label>
              <Input
                type="number"
                min="1"
                step="0.01"
                required
                value={fee}
                onChange={(e) => onChange({ registration_fee: e.target.value })}
                placeholder="e.g. 100"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">UPI ID (optional)</label>
              <Input
                value={upiId}
                onChange={(e) => onChange({ payment_upi_id: e.target.value })}
                placeholder="e.g. club@okaxis"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium flex items-center gap-1.5">
              <QrCode className="h-3.5 w-3.5 text-primary" />
              Payment QR code *
            </label>
            {qrUrl && (
              <div className="relative w-fit rounded-lg border border-border bg-white p-1.5">
                <img src={qrUrl} alt="Payment QR code" className="h-24 w-24 object-contain" />
                <button
                  type="button"
                  aria-label="Remove payment QR code"
                  onClick={() => onChange({ payment_qr_url: "" })}
                  className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs hover:bg-secondary">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {uploading ? "Compressing and uploading..." : qrUrl ? "Replace QR code" : "Upload QR code"}
              <input
                type="file"
                accept="image/*"
                disabled={uploading}
                onChange={(e) => {
                  void handleQrUpload(e.target.files?.[0]);
                  e.currentTarget.value = "";
                }}
                className="hidden"
              />
            </label>
            {error && <p className="text-xs text-destructive">{error}</p>}
            <p className="text-[11px] text-muted-foreground">
              QR images are compressed before upload. Attendees must provide their transaction ID and a payment screenshot.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
