import type { AnswerValue, FormField, SubmissionDTO } from './types';
import { TERMS_AGREED } from './fields';
import { fileRefs } from './files';
import { formatDate } from './utils';
import { scaleBounds } from './validation';
import { rsvpLabel } from './rsvp';

/** Human-readable string for an answer cell. */
export function formatAnswer(field: FormField, value: AnswerValue | undefined, locale?: string): string {
  if (value === undefined || value === null || value === '') return '';
  if (field.type === 'file') return fileRefs(value).map((r) => r.name).join(', ');
  if (field.type === 'rsvp') return rsvpLabel(field, value);
  if (Array.isArray(value)) return value.join(', ');
  if (field.type === 'date' && typeof value === 'string') return formatDate(value, locale);
  if (field.type === 'rating' || field.type === 'scale') return `${value} / ${scaleBounds(field).max}`;
  if (field.type === 'terms') return value === TERMS_AGREED ? 'Agreed' : '';
  return String(value);
}

/** Comparable value for sorting. */
export function sortValue(field: FormField, value: AnswerValue | undefined): string | number {
  if (value === undefined) return '';
  if (field.type === 'file') return fileRefs(value).length;
  if (typeof value === 'number') return value;
  if (Array.isArray(value)) return value.join(', ').toLowerCase();
  return value.toLowerCase();
}

export function csvCell(v: string) {
  // Spreadsheet formula injection: text starting with = + - @ (or tab / CR) would run as a formula
  // when the CSV is opened in Excel/Sheets, so it's prefixed with ' — plain numbers like -5 are kept.
  if (/^[=+\-@\t\r]/.test(v) && !/^[+-]?\d+(\.\d+)?$/.test(v)) v = `'${v}`;
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function toCSV(fields: FormField[], rows: SubmissionDTO[], quiz: boolean, withLanguage = false) {
  const header = ['Submission ID', 'Submitted at', ...(withLanguage ? ['Language'] : []), ...(quiz ? ['Score', 'Max score'] : []), ...fields.map((f) => f.label)];
  const lines = rows.map((r) =>
    [
      r.id,
      new Date(r.createdAt).toISOString(),
      ...(withLanguage ? [r.language ?? ''] : []),
      ...(quiz ? [String(r.score ?? ''), String(r.maxScore ?? '')] : []),
      ...fields.map((f) => {
        const v = r.data[f.id];
        if (f.type === 'terms') return v === TERMS_AGREED ? 'Agreed' : '';
        if (f.type === 'file') return fileRefs(v).map((x) => x.name).join('; ');
        if (f.type === 'rsvp') return rsvpLabel(f, v);
        return Array.isArray(v) ? v.join('; ') : v === undefined ? '' : String(v);
      }),
    ]
      .map(csvCell)
      .join(','),
  );
  return [header.map(csvCell).join(','), ...lines].join('\r\n');
}


/** Rows of plain text cells → CSV (header first). */
export const csvTable = (rows: string[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n');

/** Saves CSV text as a file in the browser (with a BOM, so Excel reads UTF-8). */
export function downloadCsv(csv: string, baseName: string, suffix: string) {
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${baseName.replace(/[^\w-]+/g, '_').toLowerCase()}_${suffix}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
