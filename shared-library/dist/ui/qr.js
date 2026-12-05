// A small QR Code encoder (ISO/IEC 18004): byte mode, error correction level M, versions 1 to 20 (up to 666 bytes),
// enough for a UPI payment link. No runtime imports, so it is unit-tested directly (node --test) and decoded in a test.
// Error-correction codewords per block and number of blocks, level M, by version (index 0 unused).
const ECC_PER_BLOCK_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
const BLOCKS_M = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
const MAX_VERSION = 20;
function rawDataModules(version) {
    let result = (16 * version + 128) * version + 64;
    if (version >= 2) {
        const align = Math.floor(version / 7) + 2;
        result -= (25 * align - 10) * align - 55;
        if (version >= 7)
            result -= 36;
    }
    return result;
}
const dataCodewords = (version) => Math.floor(rawDataModules(version) / 8) - ECC_PER_BLOCK_M[version] * BLOCKS_M[version];
function gfMultiply(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
        z = (z << 1) ^ ((z >>> 7) * 0x11d);
        z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xff;
}
function rsDivisor(degree) {
    const result = new Array(degree - 1).fill(0);
    result.push(1);
    let root = 1;
    for (let i = 0; i < degree; i++) {
        for (let j = 0; j < result.length; j++) {
            result[j] = gfMultiply(result[j], root);
            if (j + 1 < result.length)
                result[j] ^= result[j + 1];
        }
        root = gfMultiply(root, 0x02);
    }
    return result;
}
function rsRemainder(data, divisor) {
    const result = divisor.map(() => 0);
    for (const b of data) {
        const factor = b ^ result.shift();
        result.push(0);
        divisor.forEach((coef, i) => { result[i] ^= gfMultiply(coef, factor); });
    }
    return result;
}
function utf8(text) {
    return Array.from(new TextEncoder().encode(text));
}
function alignmentPositions(version, size) {
    if (version === 1)
        return [];
    const count = Math.floor(version / 7) + 2;
    const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
    const result = [6];
    for (let pos = size - 7; result.length < count; pos -= step)
        result.splice(1, 0, pos);
    return result;
}
export function encodeQr(text) {
    const bytes = utf8(text);
    let version = 1;
    for (; version <= MAX_VERSION; version++) {
        const countBits = version <= 9 ? 8 : 16;
        if (4 + countBits + bytes.length * 8 <= dataCodewords(version) * 8)
            break;
    }
    if (version > MAX_VERSION)
        throw new Error('Text is too long for a QR code.');
    const size = version * 4 + 17;
    // Data bits: mode, length, bytes, terminator, pad to a byte, then alternating pad bytes.
    const bits = [];
    const push = (value, length) => { for (let i = length - 1; i >= 0; i--)
        bits.push((value >>> i) & 1); };
    push(0x4, 4);
    push(bytes.length, version <= 9 ? 8 : 16);
    bytes.forEach((b) => push(b, 8));
    const capacity = dataCodewords(version) * 8;
    push(0, Math.min(4, capacity - bits.length));
    push(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11)
        push(pad, 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8)
        data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    // Split into blocks, add Reed-Solomon codewords, interleave.
    const blocks = BLOCKS_M[version];
    const eccLen = ECC_PER_BLOCK_M[version];
    const rawCodewords = Math.floor(rawDataModules(version) / 8);
    const shortBlocks = blocks - (rawCodewords % blocks);
    const shortLen = Math.floor(rawCodewords / blocks);
    const divisor = rsDivisor(eccLen);
    const all = [];
    for (let i = 0, k = 0; i < blocks; i++) {
        const dat = data.slice(k, k + shortLen - eccLen + (i < shortBlocks ? 0 : 1));
        k += dat.length;
        const ecc = rsRemainder(dat, divisor);
        if (i < shortBlocks)
            dat.push(0);
        all.push(dat.concat(ecc));
    }
    const codewords = [];
    for (let i = 0; i < all[0].length; i++) {
        all.forEach((block, j) => { if (i !== shortLen - eccLen || j >= shortBlocks)
            codewords.push(block[i]); });
    }
    const modules = Array.from({ length: size }, () => new Array(size).fill(false));
    const isFunction = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, dark) => { modules[y][x] = dark; isFunction[y][x] = true; };
    // Function patterns: timing, finders, alignment, reserved format area, version.
    for (let i = 0; i < size; i++) {
        set(6, i, i % 2 === 0);
        set(i, 6, i % 2 === 0);
    }
    const finder = (x, y) => {
        for (let dy = -4; dy <= 4; dy++)
            for (let dx = -4; dx <= 4; dx++) {
                const dist = Math.max(Math.abs(dx), Math.abs(dy));
                const xx = x + dx, yy = y + dy;
                if (xx >= 0 && xx < size && yy >= 0 && yy < size)
                    set(xx, yy, dist !== 2 && dist !== 4);
            }
    };
    finder(3, 3);
    finder(size - 4, 3);
    finder(3, size - 4);
    const align = alignmentPositions(version, size);
    const last = align.length - 1;
    align.forEach((ax, i) => align.forEach((ay, j) => {
        if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0))
            return;
        for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++)
                set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const drawFormat = (mask) => {
        const value = (0 << 3) | mask; // level M = 00
        let rem = value;
        for (let i = 0; i < 10; i++)
            rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        const f = ((value << 10) | rem) ^ 0x5412;
        const bit = (i) => ((f >>> i) & 1) !== 0;
        for (let i = 0; i <= 5; i++)
            set(8, i, bit(i));
        set(8, 7, bit(6));
        set(8, 8, bit(7));
        set(7, 8, bit(8));
        for (let i = 9; i < 15; i++)
            set(14 - i, 8, bit(i));
        for (let i = 0; i < 8; i++)
            set(size - 1 - i, 8, bit(i));
        for (let i = 8; i < 15; i++)
            set(8, size - 15 + i, bit(i));
        set(8, size - 8, true);
    };
    drawFormat(0);
    if (version >= 7) {
        let rem = version;
        for (let i = 0; i < 12; i++)
            rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
        const v = (version << 12) | rem;
        for (let i = 0; i < 18; i++) {
            const dark = ((v >>> i) & 1) !== 0;
            const a = size - 11 + (i % 3), b = Math.floor(i / 3);
            set(a, b, dark);
            set(b, a, dark);
        }
    }
    // Data in the zigzag order, two columns at a time from the bottom right.
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6)
            right = 5;
        for (let vert = 0; vert < size; vert++)
            for (let j = 0; j < 2; j++) {
                const x = right - j;
                const upward = ((right + 1) & 2) === 0;
                const y = upward ? size - 1 - vert : vert;
                if (!isFunction[y][x] && i < codewords.length * 8) {
                    modules[y][x] = ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0;
                    i++;
                }
            }
    }
    const masked = (mask, x, y) => {
        switch (mask) {
            case 0: return (x + y) % 2 === 0;
            case 1: return y % 2 === 0;
            case 2: return x % 3 === 0;
            case 3: return (x + y) % 3 === 0;
            case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
            case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
            case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
            default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
        }
    };
    const applyMask = (mask) => {
        for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++)
                if (!isFunction[y][x] && masked(mask, x, y))
                    modules[y][x] = !modules[y][x];
    };
    // Pick the mask with the lowest penalty (runs, 2x2 blocks, finder-like patterns, dark/light balance).
    let best = 0, bestPenalty = Infinity;
    for (let mask = 0; mask < 8; mask++) {
        applyMask(mask);
        drawFormat(mask);
        const penalty = penaltyScore(modules, size);
        if (penalty < bestPenalty) {
            bestPenalty = penalty;
            best = mask;
        }
        applyMask(mask); // undo (XOR)
    }
    applyMask(best);
    drawFormat(best);
    return { size, version, mask: best, modules };
}
function penaltyScore(m, size) {
    let result = 0;
    const lines = (get) => {
        for (let a = 0; a < size; a++) {
            let run = 1;
            for (let b = 1; b <= size; b++) {
                if (b < size && get(a, b) === get(a, b - 1))
                    run++;
                else {
                    if (run >= 5)
                        result += run - 2;
                    run = 1;
                }
            }
            for (let b = 0; b + 10 < size; b++) {
                const s = Array.from({ length: 11 }, (_, k) => (get(a, b + k) ? 1 : 0)).join('');
                if (s === '10111010000' || s === '00001011101')
                    result += 40;
            }
        }
    };
    lines((y, x) => m[y][x]);
    lines((x, y) => m[y][x]);
    let dark = 0;
    for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
            if (m[y][x])
                dark++;
            if (x + 1 < size && y + 1 < size && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1])
                result += 3;
        }
    const total = size * size;
    result += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
    return result;
}
/** An SVG path ("M x y h1 v1 h-1 z" per dark module) for a matrix, with a quiet zone of `margin` modules. */
export function qrSvgPath(matrix, margin = 4) {
    const parts = [];
    matrix.modules.forEach((row, y) => row.forEach((dark, x) => { if (dark)
        parts.push(`M${x + margin} ${y + margin}h1v1h-1z`); }));
    return parts.join('');
}
