import { Alert, Box, Divider, Stack, Typography } from '@mui/material';
import type { Sale } from '../api';
import { PAYMENT_LABELS, rupeesInWords, stateName } from '../posModel';
import { dateTime, money } from '../format';
import { tenderDetail } from './PaymentDialog';

const row = { display: 'flex', justifyContent: 'space-between', gap: 2 } as const;
const small = { fontSize: 11, color: '#475569' } as const;
const rate = (value: number | null | undefined) => `${Number(value ?? 0)}%`;

/**
 * A till receipt, or a GST tax invoice when the store issues them. The same markup is printed (see printReceipt), so it
 * stays narrow and plain. A receipt printed while offline is marked provisional until the sale reaches the server.
 */
export function ReceiptView({ sale }: { sale: Sale }) {
  const m = (value: number) => money(value, sale.currency);
  const gst = sale.gst ?? null;
  const mixed = new Set(sale.lines.map((l) => Number(l.taxRatePercent ?? sale.taxRatePercent))).size > 1;
  return (
    <Box className="pos-receipt" sx={{ fontFamily: '"Roboto Mono", ui-monospace, Menlo, Consolas, monospace', fontSize: 13, color: '#0F172A',
      maxWidth: 380, mx: 'auto', bgcolor: '#fff', p: 2.5, borderRadius: 2, border: '1px dashed #CBD5E1' }}>
      {sale.pendingSync && (
        <Alert severity="warning" sx={{ mb: 1.5, py: 0, fontFamily: 'inherit', fontSize: 12 }}>
          Provisional receipt — saved offline on this till. It gets its final number when the till reconnects.
        </Alert>
      )}
      <Typography align="center" sx={{ fontFamily: 'inherit', fontWeight: 800, fontSize: 16, whiteSpace: 'pre-line' }}>
        {gst?.sellerLegalName || sale.receiptHeader || 'Receipt'}
      </Typography>
      {gst && (
        <Box sx={{ textAlign: 'center', ...small }}>
          {gst.sellerLegalName && sale.receiptHeader && <div style={{ whiteSpace: 'pre-line' }}>{sale.receiptHeader}</div>}
          {gst.sellerAddress && <div>{gst.sellerAddress}</div>}
          <div>GSTIN: <strong>{gst.sellerGstin}</strong></div>
          {gst.sellerStateCode && <div>State: {stateName(gst.sellerStateCode)} ({gst.sellerStateCode})</div>}
          <Typography sx={{ fontFamily: 'inherit', fontWeight: 800, fontSize: 14, mt: 1, letterSpacing: '.08em', color: '#0F172A' }}>TAX INVOICE</Typography>
        </Box>
      )}
      <Stack spacing={0.25} sx={{ mt: 1, mb: 1.5, color: '#475569' }}>
        <Box sx={row}><span>{gst ? 'Invoice no.' : 'Receipt'}</span><strong>{sale.receiptNumber}</strong></Box>
        <Box sx={row}><span>Date</span><span>{dateTime(sale.createdAt)}</span></Box>
        {sale.createdOffline && !sale.pendingSync && sale.offlineCreatedAt && (
          <Box sx={row}><span>Rung up offline</span><span>{dateTime(sale.offlineCreatedAt)}</span></Box>
        )}
        {sale.registerName && <Box sx={row}><span>Register</span><span>{sale.registerName}</span></Box>}
        {sale.tableName && <Box sx={row}><span>Table</span><span>{sale.tableName}</span></Box>}
        {sale.cashierEmail && <Box sx={row}><span>Cashier</span><span>{sale.cashierEmail.split('@')[0]}</span></Box>}
        {gst && gst.placeOfSupply && <Box sx={row}><span>Place of supply</span><span>{stateName(gst.placeOfSupply)} ({gst.placeOfSupply})</span></Box>}
        {(gst?.customerName || sale.customerName) && <Box sx={row}><span>Customer</span><span>{gst?.customerName || sale.customerName}</span></Box>}
        {gst?.customerGstin && <Box sx={row}><span>Customer GSTIN</span><strong>{gst.customerGstin}</strong></Box>}
      </Stack>
      <Divider sx={{ borderStyle: 'dashed' }} />
      <Stack spacing={1} sx={{ my: 1.5 }}>
        {sale.lines.map((line) => (
          <Box key={line.id}>
            <Box sx={row}><span style={{ fontWeight: 600 }}>{line.name}</span><span>{m(line.lineTotal)}</span></Box>
            <Box sx={{ ...row, color: '#64748B', fontSize: 12 }}>
              <span>{line.quantity} × {m(line.unitPrice)}{line.sku && !gst ? ` · ${line.sku}` : ''}</span>
              {line.lineDiscount > 0 && <span>−{m(line.lineDiscount)}</span>}
            </Box>
            {gst && line.taxableAmount !== null && line.taxableAmount !== undefined && (
              <Box sx={{ ...row, ...small }}>
                <span>{line.hsnCode ? `HSN ${line.hsnCode} · ` : ''}GST {rate(line.taxRatePercent)}</span>
                <span>taxable {m(line.taxableAmount)}</span>
              </Box>
            )}
            {line.serialNumber && <Box sx={{ ...row, color: '#334155', fontSize: 12 }}><span>{/^\d{15}$/.test(line.serialNumber) ? 'IMEI' : 'Serial no.'} {line.serialNumber}</span></Box>}
            {line.prescriptionRef && <Box sx={{ ...row, color: '#334155', fontSize: 12 }}><span>Rx: {line.prescriptionRef}</span></Box>}
            {line.refundedQuantity > 0 && (
              <Box sx={{ ...row, color: '#B45309', fontSize: 12 }}><span>Refunded {line.refundedQuantity}</span><span>−{m(line.refundedAmount)}</span></Box>
            )}
          </Box>
        ))}
      </Stack>
      <Divider sx={{ borderStyle: 'dashed' }} />
      <Stack spacing={0.25} sx={{ my: 1.5 }}>
        <Box sx={row}><span>Subtotal</span><span>{m(sale.subtotal)}</span></Box>
        {sale.discountTotal > 0 && <Box sx={row}><span>Discounts</span><span>−{m(sale.discountTotal)}</span></Box>}
        {gst ? (
          <>
            <Box sx={row}><span>Taxable value</span><span>{m(gst.taxableTotal)}</span></Box>
            {gst.interState
              ? <Box sx={row}><span>IGST</span><span>{m(gst.igstTotal)}</span></Box>
              : <><Box sx={row}><span>CGST</span><span>{m(gst.cgstTotal)}</span></Box><Box sx={row}><span>SGST/UTGST</span><span>{m(gst.sgstTotal)}</span></Box></>}
          </>
        ) : (
          <Box sx={row}><span>Tax{mixed ? '' : ` (${Number(sale.taxRatePercent)}%)`}</span><span>{m(sale.taxTotal)}</span></Box>
        )}
        <Box sx={{ ...row, fontSize: 18, fontWeight: 800, mt: 0.5 }}><span>Total</span><span>{m(sale.total)}</span></Box>
        {gst && sale.currency === 'INR' && <Typography sx={{ fontFamily: 'inherit', ...small, mt: 0.5 }}>{rupeesInWords(sale.total)}</Typography>}
      </Stack>
      {gst && gst.summary.length > 0 && (
        <>
          <Divider sx={{ borderStyle: 'dashed' }} />
          <Box component="table" sx={{ width: '100%', my: 1.5, borderCollapse: 'collapse', ...small, '& td, & th': { textAlign: 'right', py: 0.25 },
            '& th:first-of-type, & td:first-of-type': { textAlign: 'left' } }}>
            <thead>
              <tr><th>HSN</th><th>Rate</th><th>Taxable</th>{gst.interState ? <th>IGST</th> : <><th>CGST</th><th>SGST</th></>}</tr>
            </thead>
            <tbody>
              {gst.summary.map((r, i) => (
                <tr key={i}>
                  <td>{r.hsnCode ?? '—'}</td><td>{rate(r.taxRatePercent)}</td><td>{Number(r.taxableAmount).toFixed(2)}</td>
                  {gst.interState ? <td>{Number(r.igst).toFixed(2)}</td> : <><td>{Number(r.cgst).toFixed(2)}</td><td>{Number(r.sgst).toFixed(2)}</td></>}
                </tr>
              ))}
            </tbody>
          </Box>
        </>
      )}
      <Divider sx={{ borderStyle: 'dashed' }} />
      <Stack spacing={0.25} sx={{ my: 1.5 }}>
        {sale.payments.map((payment, index) => (
          <Box key={index}>
            <Box sx={row}><span>{PAYMENT_LABELS[payment.method]}</span><span>{m(payment.amount)}</span></Box>
            {tenderDetail(payment) && <Box sx={small}>{tenderDetail(payment)}{payment.payeeVpa ? ` · to ${payment.payeeVpa}` : ''}</Box>}
          </Box>
        ))}
        {sale.changeDue > 0 && <Box sx={{ ...row, fontWeight: 700 }}><span>Change</span><span>{m(sale.changeDue)}</span></Box>}
      </Stack>
      {sale.refunds.length > 0 && (
        <>
          <Divider sx={{ borderStyle: 'dashed' }} />
          <Stack spacing={0.25} sx={{ my: 1.5, color: '#B45309' }}>
            {sale.refunds.map((refund) => (
              <Box key={refund.id} sx={row}><span>{refund.refundNumber} · {PAYMENT_LABELS[refund.method]}</span><span>−{m(refund.amount)}</span></Box>
            ))}
          </Stack>
        </>
      )}
      {sale.customerNote && <Typography sx={{ fontFamily: 'inherit', fontSize: 12, color: '#475569', mb: 1 }}>Note: {sale.customerNote}</Typography>}
      <Typography align="center" sx={{ fontFamily: 'inherit', fontSize: 12, color: '#64748B', whiteSpace: 'pre-line', mt: 1 }}>
        {sale.receiptFooter || 'Thank you for shopping with us!'}
      </Typography>
      {gst && <Typography align="center" sx={{ fontFamily: 'inherit', ...small, mt: 1 }}>This is a computer-generated invoice.</Typography>}
    </Box>
  );
}

const PRINT_STYLE_ID = 'pos-receipt-print-style';

/** Prints only the open receipt or report (the rest of the page is hidden while printing). */
export function printReceipt() {
  if (!document.getElementById(PRINT_STYLE_ID)) {
    const style = document.createElement('style');
    style.id = PRINT_STYLE_ID;
    style.textContent = `@media print {
  body * { visibility: hidden !important; }
  .pos-receipt, .pos-receipt * { visibility: visible !important; }
  .pos-print-area, .pos-print-area * { visibility: visible !important; }
  .pos-receipt { position: absolute !important; left: 0; top: 0; width: 80mm; max-width: 80mm !important; border: 0 !important; padding: 0 !important; }
  .pos-print-area { position: absolute !important; left: 0; top: 0; width: 100%; }
}`;
    document.head.appendChild(style);
  }
  window.print();
}
