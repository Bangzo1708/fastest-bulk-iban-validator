// Bulk IBAN checksum validator: one pass over the input bytes.
// Per line we skip spaces, fold a-z to A-Z, validate the shape with flags,
// and carry the mod-97 remainder for characters from position 5 on; the
// first four characters are folded in at end of line (they move to the end
// in the IBAN rule), which is one multiply-add and one % 97.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

// Answers are at most 11 bytes ("XX INVALID\n"); a typical line is far
// longer than its answer, so n bytes is almost always enough. Grow if a
// file of mostly empty lines ever needs more.
let out = Buffer.allocUnsafe(n > 1024 ? n : 1024);
let op = 0;

// Per-line state.
let pos = 0; // normalized character count (non-ASCII counts once)
let rem = 0; // mod-97 remainder of characters from position 5 on
let head = 0; // first four characters as one number (letters take 2 digits)
let bad = 0; // pattern broken somewhere
let leadBad = 0; // first two characters are not both A-Z
let c0 = 88; // 'X'
let c1 = 88;

function finishLine() {
  if (op + 11 > out.length) {
    const bigger = Buffer.allocUnsafe(out.length * 2);
    out.copy(bigger, 0, 0, op);
    out = bigger;
  }
  // Fold the moved-to-the-end head in: its width is 100*100*10*10.
  const valid =
    bad === 0 &&
    pos >= 15 &&
    pos <= 34 &&
    (rem * 1000000 + head) % 97 === 1;
  if (leadBad === 0 && pos >= 2) {
    out[op++] = c0;
    out[op++] = c1;
  } else {
    out[op++] = 88;
    out[op++] = 88;
  }
  out[op++] = 32;
  if (valid) {
    out[op++] = 86; // V
    out[op++] = 65; // A
    out[op++] = 76; // L
    out[op++] = 73; // I
    out[op++] = 68; // D
  } else {
    out[op++] = 73; // I
    out[op++] = 78; // N
    out[op++] = 86; // V
    out[op++] = 65; // A
    out[op++] = 76; // L
    out[op++] = 73; // I
    out[op++] = 68; // D
  }
  out[op++] = 10;
  pos = 0;
  rem = 0;
  head = 0;
  bad = 0;
  leadBad = 0;
  c0 = 88;
  c1 = 88;
}

for (let i = 0; i < n; i++) {
  let b = buf[i];
  if (b === 10) {
    finishLine();
    continue;
  }
  if (b === 32) continue;
  if (b >= 97 && b <= 122) b -= 32; // a-z -> A-Z
  pos++;
  if (pos > 4) {
    if (b >= 48 && b <= 57) {
      rem = rem * 10 + (b - 48);
    } else if (b >= 65 && b <= 90) {
      rem = rem * 100 + (b - 55);
    } else if (b >= 128 && b < 192) {
      pos--; // UTF-8 continuation byte: not a new character
      continue;
    } else {
      bad = 1; // punctuation or a non-ASCII letter
      continue;
    }
    // Reduce rarely: rem stays below 1e9 between reductions, so a letter
    // step peaks near 1e11 and the end-of-line rem * 1e6 near 1e15, both
    // exact integers in a double, and % 97 stays exact.
    if (rem >= 1000000000) rem %= 97;
  } else if (pos <= 2) {
    if (b >= 65 && b <= 90) {
      if (pos === 1) c0 = b;
      else c1 = b;
      head = head * 100 + (b - 55);
    } else {
      leadBad = 1;
      bad = 1;
      if (b >= 128 && b < 192) pos--;
    }
  } else {
    // Positions 3 and 4 are the check digits.
    if (b >= 48 && b <= 57) {
      head = head * 10 + (b - 48);
    } else {
      bad = 1;
      if (b >= 128 && b < 192) pos--;
    }
  }
}
// Spec says every line ends with LF; still answer a trailing partial line.
if (n > 0 && buf[n - 1] !== 10) finishLine();

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outDir + '/' + outName, out.subarray(0, op));
