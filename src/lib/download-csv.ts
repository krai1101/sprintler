export async function downloadCsv(filename: string, columns: string[], rows: (string | number)[][]) {
  const { stringify } = await import("csv-stringify/browser/esm/sync");
  const csv = stringify(rows, { header: true, columns, escape_formulas: true });
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
