import { useMemo } from 'react';
import { Box } from '@mui/material';
import { encodeQr, qrSvgPath } from '../qr';

/** A QR code drawn as SVG (black on white, with the quiet zone scanners need). */
export function QrCode({ value, size = 220, label }: { value: string; size?: number; label: string }) {
  const { path, dim } = useMemo(() => {
    const matrix = encodeQr(value);
    return { path: qrSvgPath(matrix, 4), dim: matrix.size + 8 };
  }, [value]);
  return (
    <Box component="svg" role="img" aria-label={label} viewBox={`0 0 ${dim} ${dim}`} width={size} height={size} shapeRendering="crispEdges"
      sx={{ display: 'block', bgcolor: '#fff', borderRadius: 1.5, border: '1px solid #E2E8F0' }}>
      <rect width={dim} height={dim} fill="#fff" />
      <path d={path} fill="#000" />
    </Box>
  );
}
