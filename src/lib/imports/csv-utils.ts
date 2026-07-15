import * as XLSX from "xlsx";

export type CsvDelimiter = "," | "\t" | ";" | "|";
export type CsvEncoding = "utf-8" | "utf-16le" | "utf-16be";

function toUint8Array(buffer: ArrayBuffer) {
  return new Uint8Array(buffer);
}

export function detectCsvEncoding(buffer: ArrayBuffer): CsvEncoding {
  const bytes = toUint8Array(buffer);

  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return "utf-8";
  }

  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return "utf-16le";
  }

  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return "utf-16be";
  }

  return "utf-8";
}

export function detectCsvDelimiter(text: string): CsvDelimiter {
  const firstLine = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);

  if (!firstLine) {
    return ",";
  }

  const candidateDelimiters: CsvDelimiter[] = [",", "\t", ";", "|"];
  const scores = candidateDelimiters.map((delimiter) => ({
    delimiter,
    score: firstLine.split(delimiter).length - 1,
  }));

  const bestMatch = scores.sort((left, right) => right.score - left.score)[0];
  return bestMatch && bestMatch.score > 0 ? bestMatch.delimiter : ",";
}

export async function readCsvWorkbook(file: File) {
  const buffer = await file.arrayBuffer();
  const encoding = detectCsvEncoding(buffer);
  const text = new TextDecoder(encoding).decode(buffer).replace(/^\uFEFF/, "");
  const delimiter = detectCsvDelimiter(text);

  return XLSX.read(text, {
    FS: delimiter,
    cellDates: false,
    raw: false,
    type: "string",
  });
}
