import { parseCsv } from './csv-parser.util';

describe('parseCsv', () => {
  it('parses a well-formed CSV into guest rows', () => {
    const rows = parseCsv('title,firstName,lastName,phone,maxAttendants\nMR,John,Smith,+94771234567,2');
    expect(rows).toEqual([{ title: 'MR', firstName: 'John', lastName: 'Smith', phone: '+94771234567', maxAttendants: 2 }]);
  });

  it('skips rows missing a required field', () => {
    const rows = parseCsv('title,firstName,lastName\n,John,Smith\nMS,Jane,Doe');
    expect(rows).toHaveLength(1);
    expect(rows[0].firstName).toBe('Jane');
  });

  it('throws when a required header is missing', () => {
    expect(() => parseCsv('firstName,lastName\nJohn,Smith')).toThrow(/missing required column/);
  });

  it('throws when there is no data row', () => {
    expect(() => parseCsv('title,firstName,lastName')).toThrow(/header row and at least one data row/);
  });
});
