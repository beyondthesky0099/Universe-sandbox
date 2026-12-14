/**
 * A minimal FITS binary-table reader: the first BINTABLE extension of a file, read whole into
 * memory, with columns pulled out by name (big-endian; numbers read from a column's first element,
 * and text columns). Enough for survey catalogues such as DESI's and Fermi's.
 */
import { readFileSync } from 'node:fs';

const BLOCK = 2880;

function readHeader(buf, start) {
  const cards = {};
  for (let pos = start; ; pos += 80) {
    const card = buf.toString('latin1', pos, pos + 80);
    const key = card.slice(0, 8).trim();
    if (key === 'END') return { cards, end: Math.ceil((pos + 80 - start) / BLOCK) * BLOCK + start };
    if (card[8] !== '=') continue;
    let value = card.slice(10).split(' /')[0].trim();
    if (value.startsWith("'")) value = value.slice(1, value.lastIndexOf("'")).trim();
    else if (value === 'T' || value === 'F') value = value === 'T';
    else value = Number(value);
    cards[key] = value;
  }
}

const SIZES = { L: 1, B: 1, I: 2, J: 4, K: 8, E: 4, D: 8, A: 1 };

/** The table's rows, column names and a reader for one scalar numeric column as Float64Array. */
export function readFitsTable(path) {
  const buf = readFileSync(path);
  let { cards, end } = readHeader(buf, 0);
  const dataBytes = (c) => Math.ceil((Math.abs(c.BITPIX) / 8) * Array.from({ length: c.NAXIS }, (_, i) => c[`NAXIS${i + 1}`]).reduce((a, b) => a * b, c.NAXIS ? 1 : 0) / BLOCK) * BLOCK;
  let pos = end + dataBytes(cards);
  ({ cards, end } = readHeader(buf, pos));
  if (cards.XTENSION !== 'BINTABLE') throw new Error(`${path}: first extension is ${cards.XTENSION}`);
  const rowBytes = cards.NAXIS1, rows = cards.NAXIS2, data = end;
  const columns = new Map();
  let offset = 0;
  for (let i = 1; i <= cards.TFIELDS; i++) {
    const form = String(cards[`TFORM${i}`]);
    const [, rep, type] = form.match(/^(\d*)([A-Z])/);
    const repeat = rep === '' ? 1 : Number(rep);
    columns.set(String(cards[`TTYPE${i}`]), { offset, type, repeat });
    offset += repeat * SIZES[type];
  }
  if (offset !== rowBytes) throw new Error(`${path}: column widths ${offset} ≠ row ${rowBytes}`);
  const column = (name) => {
    const c = columns.get(name);
    if (!c) throw new Error(`${path}: no column ${name}`);
    const out = new Float64Array(rows);
    const read = { B: (p) => buf.readUInt8(p), I: (p) => buf.readInt16BE(p), J: (p) => buf.readInt32BE(p), K: (p) => Number(buf.readBigInt64BE(p)), E: (p) => buf.readFloatBE(p), D: (p) => buf.readDoubleBE(p) }[c.type];
    if (!read) throw new Error(`${path}: column ${name} is of type ${c.type}`);
    for (let r = 0; r < rows; r++) out[r] = read(data + r * rowBytes + c.offset);
    return out;
  };
  /** A text (A) column as trimmed strings. */
  const text = (name) => {
    const c = columns.get(name);
    if (!c) throw new Error(`${path}: no column ${name}`);
    if (c.type !== 'A') throw new Error(`${path}: column ${name} is of type ${c.type}`);
    return Array.from({ length: rows }, (_, r) => buf.toString('latin1', data + r * rowBytes + c.offset, data + r * rowBytes + c.offset + c.repeat).replace(/\0.*$/s, '').trim());
  };
  return { rows, names: [...columns.keys()], column, text };
}
