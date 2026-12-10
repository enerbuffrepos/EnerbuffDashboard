export type CsvRows = readonly (readonly (string | number)[])[];

export function serializeCsv(rows: CsvRows): string {
  return rows
    .map((row) =>
      row
        .map(
          (cell) =>
            '"' +
            String(cell)
              .replace(/^[\s]*[=+@-]/, "'$&")
              .replace(/"/g, '""') +
            '"',
        )
        .join(','),
    )
    .join('\r\n');
}

export function downloadCsv(filename: string, rows: CsvRows): void {
  const url = URL.createObjectURL(
    new Blob(['\uFEFF' + serializeCsv(rows)], { type: 'text/csv;charset=utf-8;' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
