export interface ExportTable {
  title: string;
  subtitle?: string;
  columns: string[];
  rows: (string | number)[][];
  fileName: string;
}

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportExcel(t: ExportTable) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Data", {
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  ws.addRow([t.title]).font = { bold: true, size: 14 };
  if (t.subtitle) ws.addRow([t.subtitle]).font = { size: 11, italic: true };
  ws.addRow([]);
  const headerRow = ws.addRow(t.columns);
  headerRow.eachCell((c) => {
    c.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F766E" } };
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  t.rows.forEach((r, i) => {
    const row = ws.addRow(r);
    row.font = { size: 11 };
    if (i % 2 === 1) row.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0FDFA" } }));
  });
  const border = { style: "thin" as const, color: { argb: "FFCBD5E1" } };
  for (let r = headerRow.number; r <= ws.rowCount; r++) {
    ws.getRow(r).eachCell({ includeEmpty: true }, (c) => (c.border = { top: border, left: border, bottom: border, right: border }));
  }
  ws.columns.forEach((col, i) => {
    const longest = Math.max(t.columns[i]?.length ?? 8, ...t.rows.map((r) => String(r[i] ?? "").length));
    col.width = Math.min(48, Math.max(6, longest + 2));
  });
  ws.views = [{ state: "frozen", ySplit: headerRow.number }];
  ws.pageSetup.printTitlesRow = `${headerRow.number}:${headerRow.number}`;
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${t.fileName}.xlsx`);
}

export async function exportPdf(t: ExportTable) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(16);
  doc.text(t.title, 40, 44);
  if (t.subtitle) {
    doc.setFontSize(11);
    doc.text(t.subtitle, 40, 62);
  }
  autoTable(doc, {
    startY: t.subtitle ? 76 : 60,
    head: [t.columns],
    body: t.rows.map((r) => r.map(String)),
    styles: { fontSize: 10, cellPadding: 5 },
    headStyles: { fillColor: [15, 118, 110], fontSize: 11 },
    alternateRowStyles: { fillColor: [240, 253, 250] },
    didDrawPage: () => {
      const n = doc.getNumberOfPages();
      doc.setFontSize(9);
      doc.text(`Halaman ${n} · Piket Zero`, doc.internal.pageSize.getWidth() - 40, doc.internal.pageSize.getHeight() - 20, { align: "right" });
    },
  });
  doc.save(`${t.fileName}.pdf`);
}

export async function exportCsv(t: ExportTable) {
  const Papa = (await import("papaparse")).default;
  const csv = Papa.unparse({ fields: t.columns, data: t.rows });
  download(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }), `${t.fileName}.csv`);
}
