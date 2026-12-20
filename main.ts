// Bulk IBAN checksum validator: one byte pass, no regex, no BigInt.
// Per line: spaces skipped, a-z upper-cased in place. The mod-97 running
// value covers characters from position 4 on; the first four characters
// (country letters + check digits) are folded in at end of line, which is
// exactly the IBAN rearrangement. Reduction is deferred until the value
// passes 1e7 (keeping it a small integer), so most characters cost one
// multiply-add.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);

let out = Buffer.allocUnsafe(Math.max(1024, buf.length));
let o = 0; // write position in out

let n = 0; // non-space characters seen on this line
let c0 = 0, c1 = 0; // first two characters if both A-Z, else 0
let v0 = 0, v1 = 0, d2 = 0, d3 = 0; // values of first four characters
let bad = false; // pattern already broken on this line
let r = 0; // running mod-97 value for characters from position 4 on

function flush() {
  if (o + 11 > out.length) {
    const bigger = Buffer.allocUnsafe(out.length * 2);
    out.copy(bigger);
    out = bigger;
  }
  let valid = false;
  if (c0 !== 0 && c1 !== 0 && !bad && n >= 15 && n <= 34) {
    // Fold in the first four characters: CC (two letters, 10-35 each)
    // then the two check digits.
    r = (r * 100 + v0) % 97;
    r = (r * 100 + v1) % 97;
    r = (r * 10 + d2) % 97;
    r = (r * 10 + d3) % 97;
    valid = r === 1;
  }
  out[o++] = (c0 === 0 || c1 === 0) ? 88 : c0; // 'X' unless both leading chars are letters
  out[o++] = (c0 === 0 || c1 === 0) ? 88 : c1;
  out[o++] = 32; // ' '
  if (valid) {
    out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68; // VALID
  } else {
    out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
    out[o++] = 76; out[o++] = 73; out[o++] = 68; // INVALID
  }
  out[o++] = 10; // '\n'
  n = 0; c0 = 0; c1 = 0; bad = false; r = 0;
}

for (let i = 0; i < buf.length; i++) {
  const c = buf[i];
  if (c === 10) { flush(); continue; } // '\n' ends the line
  if (c === 32) continue; // spaces are removed
  if (n >= 4) {
    if (c >= 48 && c <= 57) { // digit
      if (!bad && n <= 34) {
        r = r * 10 + (c - 48);
        if (r > 1e7) r %= 97;
      }
    } else if (c >= 65 && c <= 90) { // A-Z
      if (!bad && n <= 34) {
        r = r * 100 + (c - 55);
        if (r > 1e7) r %= 97;
      }
    } else if (c >= 97 && c <= 122) { // a-z
      if (!bad && n <= 34) {
        r = r * 100 + (c - 87);
        if (r > 1e7) r %= 97;
      }
    } else {
      bad = true; // punctuation or a byte of a non-ASCII letter
    }
  } else if (n === 0) {
    if (c >= 65 && c <= 90) { c0 = c; v0 = c - 55; }
    else if (c >= 97 && c <= 122) { c0 = c - 32; v0 = c - 87; }
    else bad = true;
  } else if (n === 1) {
    if (c >= 65 && c <= 90) { c1 = c; v1 = c - 55; }
    else if (c >= 97 && c <= 122) { c1 = c - 32; v1 = c - 87; }
    else { bad = true; c0 = 0; } // second char not a letter: CC is XX
  } else if (n === 2) {
    if (c >= 48 && c <= 57) d2 = c - 48; else bad = true;
  } else { // n === 3
    if (c >= 48 && c <= 57) d3 = c - 48; else bad = true;
  }
  n++;
}
if (buf.length && buf[buf.length - 1] !== 10) flush(); // no trailing newline

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outDir + '/' + outName, out.subarray(0, o));
