import { formatBirr } from "@/lib/format";
import type { FinanceStudentExportRow, FinanceStudentsReportMetadata } from "@/types/finance-reports";

type PdfCommand = string;

const pageWidth = 842;
const pageHeight = 595;
const margin = 32;
const topHeaderHeight = 112;
const tableHeaderHeight = 24;
const footerHeight = 28;
const tableWidth = 770;
const columnWidths = [95, 145, 120, 70, 70, 70, 105, 105];

function escapePdfText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapText(value: string, maxChars: number) {
  const paragraphs = value.split("\n");
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);

    if (!words.length) {
      lines.push("");
      continue;
    }

    let current = words[0];

    for (let index = 1; index < words.length; index += 1) {
      const word = words[index];
      if (`${current} ${word}`.length <= maxChars) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }

    lines.push(current);
  }

  return lines.length ? lines : [value];
}

function estimateRowHeight(row: PdfRow) {
  const lineCounts = [
    wrapText(row.student, 18).length,
    wrapText(row.academicInformation, 24).length,
    wrapText(row.financeSetup, 18).length,
    1,
    1,
    1,
    1,
    1,
  ];

  const maxLines = Math.max(...lineCounts, 1);
  return Math.max(42, maxLines * 12 + 12);
}

type PdfRow = {
  academicInformation: string;
  balance: string;
  branch: string;
  fullName: string;
  financialClearance: string;
  paymentStatus: string;
  paid: string;
  program: string;
  student: string;
  studentId: string;
  due: string;
  financeSetup: string;
};

function buildRows(rows: FinanceStudentExportRow[]): PdfRow[] {
  return rows.map((row) => ({
    academicInformation: `${row.program}\n${row.intakeSection}\n${row.branch}`,
    balance: formatBirr(row.balance),
    branch: row.branch,
    due: formatBirr(row.amountDue),
    financeSetup: row.feeCategory,
    financialClearance: row.financialClearance,
    fullName: row.fullName,
    paid: formatBirr(row.amountPaid),
    paymentStatus: row.paymentStatus,
    program: row.program,
    student: `${row.studentId}\n${row.fullName}`,
    studentId: row.studentId,
  }));
}

function buildPages(rows: PdfRow[]) {
  const pages: PdfRow[][] = [];
  let currentPage: PdfRow[] = [];
  let remainingHeight = pageHeight - margin * 2 - topHeaderHeight - tableHeaderHeight - footerHeight;

  for (const row of rows) {
    const rowHeight = estimateRowHeight(row);

    if (currentPage.length && rowHeight > remainingHeight) {
      pages.push(currentPage);
      currentPage = [];
      remainingHeight = pageHeight - margin * 2 - topHeaderHeight - tableHeaderHeight - footerHeight;
    }

    currentPage.push(row);
    remainingHeight -= rowHeight;
  }

  if (currentPage.length) {
    pages.push(currentPage);
  }

  return pages;
}

function drawTextCommands({
  x,
  y,
  size,
  font,
  text,
}: {
  x: number;
  y: number;
  size: number;
  font: "F1" | "F2";
  text: string;
}) {
  return `BT /${font} ${size} Tf ${x} ${y} Td (${escapePdfText(text)}) Tj ET`;
}

function drawWrappedCell({
  x,
  yTop,
  height,
  text,
  maxChars,
  bold,
}: {
  x: number;
  yTop: number;
  height: number;
  text: string;
  maxChars: number;
  bold?: boolean;
}) {
  const font = bold ? "F2" : "F1";
  const lines = wrapText(text, maxChars);
  const lineHeight = 11;
  const totalTextHeight = lines.length * lineHeight;
  const startY = yTop - 10 - Math.max(0, (height - 18 - totalTextHeight) / 2) - 8;

  return lines
    .map((line, index) => drawTextCommands({ x: x + 6, y: startY - index * lineHeight, size: 9.2, font, text: line }))
    .join("\n");
}

function drawTextBlock({
  commands,
  x,
  y,
  size,
  font,
  text,
  maxChars,
  lineHeight = 11,
}: {
  commands: PdfCommand[];
  x: number;
  y: number;
  size: number;
  font: "F1" | "F2";
  text: string;
  maxChars: number;
  lineHeight?: number;
}) {
  const lines = wrapText(text, maxChars);

  lines.forEach((line, index) => {
    commands.push(drawTextCommands({ x, y: y - index * lineHeight, size, font, text: line }));
  });

  return y - lines.length * lineHeight;
}

function buildPageContent(
  metadata: FinanceStudentsReportMetadata,
  pageRows: PdfRow[],
  pageIndex: number,
  totalPages: number,
) {
  const commands: PdfCommand[] = [];
  const tableLeft = margin;
  const headerTop = pageHeight - margin - 20;
  const subtitleTop = headerTop - 16;
  let cursorY = subtitleTop - 20;

  commands.push(drawTextCommands({ x: tableLeft, y: headerTop, size: 18, font: "F2", text: metadata.collegeName }));
  commands.push(drawTextCommands({ x: tableLeft, y: subtitleTop, size: 14, font: "F2", text: metadata.title }));

  cursorY = drawTextBlock({
    commands,
    x: tableLeft,
    y: cursorY,
    size: 9.5,
    font: "F1",
    text: `Academic Year: ${metadata.academicYear} | Branch: ${metadata.branch}`,
    maxChars: 120,
    lineHeight: 12,
  });
  cursorY = drawTextBlock({
    commands,
    x: tableLeft,
    y: cursorY - 2,
    size: 9.5,
    font: "F1",
    text: `Generated By: ${metadata.generatedBy} | Generated At: ${metadata.generatedAt}`,
    maxChars: 120,
    lineHeight: 12,
  });
  cursorY = drawTextBlock({
    commands,
    x: tableLeft,
    y: cursorY - 2,
    size: 9.5,
    font: "F1",
    text: `Export Permission: ${metadata.exportPermission} | Exported Students: ${metadata.recordCount}`,
    maxChars: 120,
    lineHeight: 12,
  });
  cursorY = drawTextBlock({
    commands,
    x: tableLeft,
    y: cursorY - 2,
    size: 9.5,
    font: "F1",
    text: `Applied Filters: ${metadata.appliedFilters
      .map((item) => `${item.label}: ${item.value}`)
      .join(" | ")}`,
    maxChars: 88,
    lineHeight: 11,
  });
  cursorY = drawTextBlock({
    commands,
    x: tableLeft,
    y: cursorY - 2,
    size: 9.5,
    font: "F1",
    text: `Total Amount Due: ${formatBirr(metadata.totalAmountDue)} | Total Amount Paid: ${formatBirr(metadata.totalAmountPaid)} | Total Outstanding Balance: ${formatBirr(metadata.totalOutstandingBalance)}`,
    maxChars: 120,
    lineHeight: 12,
  });

  const tableHeaderTop = cursorY - 14;
  const tableBodyTop = tableHeaderTop - tableHeaderHeight;

  const columnLabels = [
    "Student",
    "Academic Information",
    "Finance Setup",
    "Due",
    "Paid",
    "Balance",
    "Payment Status",
    "Financial Clearance",
  ];

  let x = tableLeft;
  commands.push(`q 0.96 0.97 0.99 rg ${tableLeft} ${tableBodyTop} ${tableWidth} ${tableHeaderHeight} re f Q`);
  commands.push(`q 0.78 0.82 0.87 RG ${tableLeft} ${tableBodyTop} ${tableWidth} ${tableHeaderHeight} re S Q`);

  for (let index = 0; index < columnWidths.length; index += 1) {
    const width = columnWidths[index];
    commands.push(
      drawTextCommands({
        x: x + 6,
        y: tableBodyTop + 8,
        size: 8.5,
        font: "F2",
        text: columnLabels[index],
      }),
    );
    x += width;
  }

  let currentY = tableBodyTop - 18;
  const rowGap = 6;

  pageRows.forEach((row) => {
    const rowHeight = estimateRowHeight(row);
    const cellTop = currentY + rowHeight;
    const cellTexts = [
      row.student,
      row.academicInformation,
      row.financeSetup,
      row.due,
      row.paid,
      row.balance,
      row.paymentStatus,
      row.financialClearance,
    ];

    let left = tableLeft;
    for (let index = 0; index < columnWidths.length; index += 1) {
      const width = columnWidths[index];
      commands.push(`q 0.90 0.92 0.95 RG ${left} ${currentY} ${width} ${rowHeight} re S Q`);
      commands.push(
        drawWrappedCell({
          x: left,
          yTop: cellTop,
          height: rowHeight,
          text: cellTexts[index],
          maxChars: [18, 24, 18, 12, 12, 12, 16, 16][index],
          bold: index === 0 || index >= 3,
        }),
      );
      left += width;
    }

    currentY -= rowHeight + rowGap;
  });

  commands.push(
    drawTextCommands({
      x: tableLeft,
      y: 18,
      size: 8.5,
      font: "F1",
      text: `Generated by ${metadata.generatedBy} on ${metadata.generatedAt}`,
    }),
  );
  commands.push(
    drawTextCommands({
      x: pageWidth - margin - 70,
      y: 18,
      size: 8.5,
      font: "F1",
      text: `Page ${pageIndex + 1} of ${totalPages}`,
    }),
  );

  return commands.join("\n");
}

function buildPdfObjects(pages: string[]) {
  const objects: string[] = [];
  const addObject = (content: string) => {
    objects.push(content);
    return objects.length;
  };

  const catalogId = addObject("");
  const pagesId = addObject("");
  const fontRegularId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const fontBoldId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

  const pageIds: number[] = [];

  pages.forEach((pageContent) => {
    const contentStream = `<< /Length ${pageContent.length} >>\nstream\n${pageContent}\nendstream`;
    const contentId = addObject(contentStream);
    const pageId = addObject(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  });

  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;

  return objects;
}

function encodePdf(objects: string[]) {
  const header = "%PDF-1.4\n%AMC-ERP\n";
  const chunks: string[] = [header];
  const offsets: number[] = [0];
  let offset = header.length;

  for (let index = 0; index < objects.length; index += 1) {
    const objectNumber = index + 1;
    const objectString = `${objectNumber} 0 obj\n${objects[index]}\nendobj\n`;
    chunks.push(objectString);
    offsets.push(offset);
    offset += objectString.length;
  }

  const xrefOffset = offset;
  const xrefLines = [`xref`, `0 ${objects.length + 1}`, `0000000000 65535 f `];

  for (let index = 1; index < offsets.length; index += 1) {
    xrefLines.push(`${String(offsets[index]).padStart(10, "0")} 00000 n `);
  }

  const trailer = [`trailer`, `<< /Size ${objects.length + 1} /Root 1 0 R >>`, `startxref`, `${xrefOffset}`, `%%EOF`].join(
    "\n",
  );

  chunks.push(`${xrefLines.join("\n")}\n${trailer}`);
  return new Blob(chunks, { type: "application/pdf" });
}

export function createFinanceStudentsPdfBlob(
  metadata: FinanceStudentsReportMetadata,
  rows: FinanceStudentExportRow[],
) {
  const pdfRows = buildRows(rows);
  const pageGroups = buildPages(pdfRows);
  const pages = pageGroups.map((pageRows, index) => buildPageContent(metadata, pageRows, index, pageGroups.length));
  const objects = buildPdfObjects(pages);
  return encodePdf(objects);
}
