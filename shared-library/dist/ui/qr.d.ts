export interface QrMatrix {
    size: number;
    version: number;
    mask: number;
    modules: boolean[][];
}
export declare function encodeQr(text: string): QrMatrix;
/** An SVG path ("M x y h1 v1 h-1 z" per dark module) for a matrix, with a quiet zone of `margin` modules. */
export declare function qrSvgPath(matrix: QrMatrix, margin?: number): string;
