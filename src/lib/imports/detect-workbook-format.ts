import type { ImportSourceFileKind } from "@/types/imports";

const zipSignature = [0x50, 0x4b, 0x03, 0x04];
const oleSignature = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

function hasSignature(bytes: Uint8Array, signature: number[]) {
  return signature.every((value, index) => bytes[index] === value);
}

function looksLikeCsv(text: string) {
  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);

  if (!firstLine) {
    return false;
  }

  return [",", "\t", ";", "|"].some((separator) => firstLine.includes(separator));
}

export async function detectWorkbookFormat(file: File): Promise<ImportSourceFileKind> {
  const headBytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());

  if (hasSignature(headBytes, zipSignature)) {
    return "xlsx";
  }

  if (hasSignature(headBytes, oleSignature)) {
    return "xls";
  }

  const sampleText = new TextDecoder("utf-8").decode(await file.slice(0, 4096).arrayBuffer());
  return looksLikeCsv(sampleText) ? "csv" : "unknown";
}

export function formatDetectedWorkbookKind(kind: ImportSourceFileKind) {
  switch (kind) {
    case "xlsx":
      return "Excel workbook (.xlsx)";
    case "xls":
      return "Legacy Excel workbook (.xls)";
    case "csv":
      return "CSV text file";
    default:
      return "Unknown file type";
  }
}

