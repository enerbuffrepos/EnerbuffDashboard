import { serializeCsv } from './csv';

describe('CSV export format', () => {
  it('preserves quoted fields, commas, newlines and CRLF row separators', () => {
    expect(
      serializeCsv([
        ['Name', 'Note'],
        ['Factory, west', 'He said "yes"'],
        ['Line break', 'first\nsecond'],
      ]),
    ).toBe('"Name","Note"\r\n"Factory, west","He said ""yes"""\r\n"Line break","first\nsecond"');
  });
  it('retains spreadsheet formula protection for text and numeric cells', () => {
    expect(serializeCsv([['=SUM(A1:A2)', '  +command', '@command', -10, 0, 'ordinary']])).toBe(
      '"\'=SUM(A1:A2)","\'  +command","\'@command","\'-10","0","ordinary"',
    );
  });
});
