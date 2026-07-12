import type { FinanceStudentExportRow, FinanceStudentsReportMetadata } from "@/types/finance-reports";

type ZipFileEntry = {
  name: string;
  data: Uint8Array;
};

const textEncoder = new TextEncoder();

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function utf8Bytes(value: string) {
  return textEncoder.encode(value);
}

function concatBytes(chunks: Uint8Array[]) {
  const size = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Uint8Array(size);
  let offset = 0;

  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  return merged;
}

function crc32(bytes: Uint8Array) {
  let crc = ~0;

  for (let index = 0; index < bytes.length; index += 1) {
    crc ^= bytes[index];

    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }

  return ~crc >>> 0;
}

function writeUint16LE(value: number) {
  const buffer = new Uint8Array(2);
  const view = new DataView(buffer.buffer);
  view.setUint16(0, value, true);
  return buffer;
}

function writeUint32LE(value: number) {
  const buffer = new Uint8Array(4);
  const view = new DataView(buffer.buffer);
  view.setUint32(0, value >>> 0, true);
  return buffer;
}

function toDosDateTime(date: Date) {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  return {
    date: ((year - 1980) << 9) | (month << 5) | day,
    time: (hours << 11) | (minutes << 5) | seconds,
  };
}

function createStoredZip(entries: ZipFileEntry[]) {
  const now = new Date();
  const { date, time } = toDosDateTime(now);
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const nameBytes = utf8Bytes(entry.name);
    const data = entry.data;
    const crc = crc32(data);
    const localHeader = concatBytes([
      writeUint32LE(0x04034b50),
      writeUint16LE(20),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint16LE(time),
      writeUint16LE(date),
      writeUint32LE(crc),
      writeUint32LE(data.length),
      writeUint32LE(data.length),
      writeUint16LE(nameBytes.length),
      writeUint16LE(0),
      nameBytes,
      data,
    ]);
    localChunks.push(localHeader);

    const centralHeader = concatBytes([
      writeUint32LE(0x02014b50),
      writeUint16LE(20),
      writeUint16LE(20),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint16LE(time),
      writeUint16LE(date),
      writeUint32LE(crc),
      writeUint32LE(data.length),
      writeUint32LE(data.length),
      writeUint16LE(nameBytes.length),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint32LE(0),
      writeUint32LE(localOffset),
      nameBytes,
    ]);
    centralChunks.push(centralHeader);

    localOffset += localHeader.length;
  }

  const centralDirectory = concatBytes(centralChunks);
  const localData = concatBytes(localChunks);
  const endRecord = concatBytes([
    writeUint32LE(0x06054b50),
    writeUint16LE(0),
    writeUint16LE(0),
    writeUint16LE(entries.length),
    writeUint16LE(entries.length),
    writeUint32LE(centralDirectory.length),
    writeUint32LE(localData.length),
    writeUint16LE(0),
  ]);

  return concatBytes([localData, centralDirectory, endRecord]);
}

function columnLetter(index: number) {
  let remainder = index + 1;
  let result = "";

  while (remainder > 0) {
    const current = (remainder - 1) % 26;
    result = String.fromCharCode(65 + current) + result;
    remainder = Math.floor((remainder - 1) / 26);
  }

  return result;
}

function cellRef(columnIndex: number, rowIndex: number) {
  return `${columnLetter(columnIndex)}${rowIndex + 1}`;
}

function inlineStringCell(ref: string, value: string, styleIndex = 0) {
  return `<c r="${ref}" t="inlineStr"${styleIndex ? ` s="${styleIndex}"` : ""}><is><t>${escapeXml(
    value,
  )}</t></is></c>`;
}

function numericCell(ref: string, value: number, styleIndex = 0) {
  return `<c r="${ref}"${styleIndex ? ` s="${styleIndex}"` : ""}><v>${value}</v></c>`;
}

function buildSheetXml({
  rows,
  frozenRows,
  dimension,
  autoFilterRef,
  columnWidths,
}: {
  rows: string[];
  frozenRows?: number;
  dimension: string;
  autoFilterRef?: string;
  columnWidths: number[];
}) {
  const colsXml = columnWidths
    .map(
      (width, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
    )
    .join("");

  const sheetViews = frozenRows
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${frozenRows}" topLeftCell="A${frozenRows + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${frozenRows + 1}" sqref="A${frozenRows + 1}"/></sheetView></sheetViews>`
    : "";

  const autoFilterXml = autoFilterRef ? `<autoFilter ref="${autoFilterRef}"/>` : "";

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  ${sheetViews}
  <dimension ref="${dimension}"/>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${rows.join("")}</sheetData>
  ${autoFilterXml}
</worksheet>`;
}

function buildReportInfoRows(metadata: FinanceStudentsReportMetadata) {
  const rows: string[] = [];

  rows.push(
    `<row r="1" spans="1:2">${inlineStringCell("A1", metadata.collegeName, 1)}${inlineStringCell(
      "B1",
      metadata.title,
      1,
    )}</row>`,
  );
  rows.push(`<row r="2" spans="1:2">${inlineStringCell("A2", "Report Info", 1)}</row>`);

  let rowIndex = 4;
  rows.push(`<row r="4" spans="1:2">${inlineStringCell("A4", "Metadata", 1)}</row>`);
  rowIndex = 5;

  const metadataEntries = [
    ["Academic Year", metadata.academicYear],
    ["Branch", metadata.branch],
    ["Generated By", metadata.generatedBy],
    ["Generated At", metadata.generatedAt],
    ["Export Permission", metadata.exportPermission],
    ["Exported Students", String(metadata.recordCount)],
    ["Total Amount Due", String(metadata.totalAmountDue)],
    ["Total Amount Paid", String(metadata.totalAmountPaid)],
    ["Total Outstanding Balance", String(metadata.totalOutstandingBalance)],
  ] as const;

  for (const [label, value] of metadataEntries) {
    rows.push(
      `<row r="${rowIndex}" spans="1:2">${inlineStringCell(`A${rowIndex}`, label)}${inlineStringCell(
        `B${rowIndex}`,
        value,
      )}</row>`,
    );
    rowIndex += 1;
  }

  rows.push(`<row r="${rowIndex}" spans="1:2">${inlineStringCell(`A${rowIndex}`, "Applied Filters", 1)}</row>`);
  rowIndex += 1;

  for (const filter of metadata.appliedFilters) {
    rows.push(
      `<row r="${rowIndex}" spans="1:2">${inlineStringCell(`A${rowIndex}`, filter.label)}${inlineStringCell(
        `B${rowIndex}`,
        filter.value,
      )}</row>`,
    );
    rowIndex += 1;
  }

  return rows;
}

function buildStudentsRows(rows: FinanceStudentExportRow[]) {
  const header = [
    "Student ID",
    "Full Name",
    "Program",
    "Intake/Section",
    "Branch",
    "Fee Category",
    "Amount Due",
    "Amount Paid",
    "Balance",
    "Payment Status",
    "Financial Clearance",
  ];

  const sheetRows = [
    `<row r="1" spans="1:11">${header
      .map((value, index) => inlineStringCell(cellRef(index, 0), value, 1))
      .join("")}</row>`,
  ];

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    sheetRows.push(
      `<row r="${rowNumber}" spans="1:11">${[
        inlineStringCell(cellRef(0, rowNumber - 1), row.studentId),
        inlineStringCell(cellRef(1, rowNumber - 1), row.fullName),
        inlineStringCell(cellRef(2, rowNumber - 1), row.program),
        inlineStringCell(cellRef(3, rowNumber - 1), row.intakeSection),
        inlineStringCell(cellRef(4, rowNumber - 1), row.branch),
        inlineStringCell(cellRef(5, rowNumber - 1), row.feeCategory),
        numericCell(cellRef(6, rowNumber - 1), row.amountDue, 2),
        numericCell(cellRef(7, rowNumber - 1), row.amountPaid, 2),
        numericCell(cellRef(8, rowNumber - 1), row.balance, 2),
        inlineStringCell(cellRef(9, rowNumber - 1), row.paymentStatus),
        inlineStringCell(cellRef(10, rowNumber - 1), row.financialClearance),
      ].join("")}</row>`,
    );
  });

  return sheetRows;
}

function buildWorkbookXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Report Info" sheetId="1" r:id="rId1"/>
    <sheet name="Finance Students" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;
}

function buildWorkbookRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
}

function buildRootRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;
}

function buildContentTypesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;
}

function buildStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="[$ETB] #,##0"/>
  </numFmts>
  <fonts count="2">
    <font>
      <sz val="11"/>
      <name val="Aptos"/>
    </font>
    <font>
      <b/>
      <sz val="11"/>
      <name val="Aptos"/>
    </font>
  </fonts>
  <fills count="2">
    <fill>
      <patternFill patternType="none"/>
    </fill>
    <fill>
      <patternFill patternType="solid">
        <fgColor rgb="FFF3F4F6"/>
        <bgColor indexed="64"/>
      </patternFill>
    </fill>
  </fills>
  <borders count="1">
    <border>
      <left/>
      <right/>
      <top/>
      <bottom/>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="0" applyFill="0"/>
    <xf numFmtId="0" fontId="1" fillId="1" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;
}

function buildCorePropsXml(metadata: FinanceStudentsReportMetadata) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:creator>${escapeXml(metadata.generatedBy)}</dc:creator>
  <cp:lastModifiedBy>${escapeXml(metadata.generatedBy)}</cp:lastModifiedBy>
  <dc:title>${escapeXml(metadata.title)}</dc:title>
  <dc:subject>${escapeXml(metadata.reportName)}</dc:subject>
  <dc:description>Finance students export for ${escapeXml(metadata.collegeName)}</dc:description>
  <dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString()}</dcterms:created>
</cp:coreProperties>`;
}

function buildAppPropsXml(metadata: FinanceStudentsReportMetadata) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>AMC ERP</Application>
  <HeadingPairs>
    <vt:vector size="2" baseType="variant">
      <vt:variant>
        <vt:lpstr>Worksheets</vt:lpstr>
      </vt:variant>
      <vt:variant>
        <vt:i4>2</vt:i4>
      </vt:variant>
    </vt:vector>
  </HeadingPairs>
  <TitlesOfParts>
    <vt:vector size="2" baseType="lpstr">
      <vt:lpstr>Report Info</vt:lpstr>
      <vt:lpstr>Finance Students</vt:lpstr>
    </vt:vector>
  </TitlesOfParts>
  <Company>${escapeXml(metadata.collegeName)}</Company>
  <LinksUpToDate>false</LinksUpToDate>
  <SharedDoc>false</SharedDoc>
  <HyperlinksChanged>false</HyperlinksChanged>
  <AppVersion>16.0000</AppVersion>
</Properties>`;
}

export function createFinanceStudentsExcelBlob(
  metadata: FinanceStudentsReportMetadata,
  rows: FinanceStudentExportRow[],
) {
  const reportInfoRows = buildReportInfoRows(metadata);
  const studentsRows = buildStudentsRows(rows);
  const reportInfoDimension = `A1:B${reportInfoRows.length}`;
  const studentDimension = `A1:K${studentsRows.length}`;

  const entries: ZipFileEntry[] = [
    { name: "[Content_Types].xml", data: utf8Bytes(buildContentTypesXml()) },
    { name: "_rels/.rels", data: utf8Bytes(buildRootRelsXml()) },
    { name: "docProps/app.xml", data: utf8Bytes(buildAppPropsXml(metadata)) },
    { name: "docProps/core.xml", data: utf8Bytes(buildCorePropsXml(metadata)) },
    { name: "xl/workbook.xml", data: utf8Bytes(buildWorkbookXml()) },
    { name: "xl/_rels/workbook.xml.rels", data: utf8Bytes(buildWorkbookRelsXml()) },
    { name: "xl/styles.xml", data: utf8Bytes(buildStylesXml()) },
    {
      name: "xl/worksheets/sheet1.xml",
      data: utf8Bytes(
        buildSheetXml({
          rows: reportInfoRows,
          dimension: reportInfoDimension,
          columnWidths: [26, 46],
        }),
      ),
    },
    {
      name: "xl/worksheets/sheet2.xml",
      data: utf8Bytes(
        buildSheetXml({
          rows: studentsRows,
          dimension: studentDimension,
          frozenRows: 1,
          autoFilterRef: `A1:K${studentsRows.length}`,
          columnWidths: [16, 24, 20, 20, 16, 22, 14, 14, 14, 18, 20],
        }),
      ),
    },
  ];

  const zipBytes = createStoredZip(entries);

  return new Blob([zipBytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
