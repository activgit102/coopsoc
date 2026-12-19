import QRCode from "qrcode";

/** Card QR as a data URL. It holds only the member's random token, never personal details. */
export async function qrDataUrl(token?: string | null): Promise<string | undefined> {
  if (!token) return undefined;
  return QRCode.toDataURL(token, { margin: 1, width: 360, errorCorrectionLevel: "M", color: { dark: "#0e314c", light: "#ffffff" } });
}
