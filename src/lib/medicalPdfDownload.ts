import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

type PdfDownloads = { saveToDownloads: (base64: string, filename: string) => Promise<string | null> };
/** Returns a success message only after a complete save, and null on cancellation. */
export async function downloadMedicalPdf(base64: string, type: "smape" | "mape"): Promise<string | null> {
  return savePdf(base64, "Alphastar-" + type.toUpperCase() + "-" + Date.now() + ".pdf");
}
export async function downloadClinicalPdf(base64: string, name: string): Promise<string | null> {
  if (typeof base64 !== "string" || base64.length > 2800000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw Error("This result PDF is invalid or too large.");
  const safeName = name.replace(/[^A-Za-z0-9._ -]/g, "_").replace(/\.pdf$/i, "").slice(0, 90) || "Medical-Result";
  return savePdf(base64, "Alphastar-Result-" + Date.now() + "-" + safeName + ".pdf");
}
async function savePdf(base64: string, filename: string): Promise<string | null> {
  if (Platform.OS === "web") {
    const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return null; // The browser, not this app, confirms completion of its download.
  }
  if (Platform.OS === "android") {
    const downloads = requireOptionalNativeModule<PdfDownloads>("AlphastarPdfExport");
    if (!downloads) throw Error("Install the latest AlphaStar app to export this PDF.");
    const uri = await downloads.saveToDownloads(base64, filename);
    if (uri) return "Saved to Downloads/AlphaStar. Keep this medical document private.";
    // Android 7-9: let the patient choose a folder instead of requesting broad storage access.
    const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!permission.granted) return null;
    const target = await FileSystem.StorageAccessFramework.createFileAsync(permission.directoryUri, filename.slice(0, -4), "application/pdf");
    await FileSystem.writeAsStringAsync(target, base64, { encoding: FileSystem.EncodingType.Base64 });
    return "Saved to your selected folder. Keep this medical document private.";
  }
  // Preserve the existing iOS export capability; this release targets Android APKs.
  if (!FileSystem.cacheDirectory || !(await Sharing.isAvailableAsync())) throw Error("PDF export is not available on this device.");
  const uri = FileSystem.cacheDirectory + filename;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  await Sharing.shareAsync(uri, { UTI: "com.adobe.pdf", mimeType: "application/pdf" });
  return null; // Keep the file available until the external reader has finished.
}
