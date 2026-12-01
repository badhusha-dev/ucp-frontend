import { useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import type { Sale } from '../api';
import type { OfflineSale } from '../posModel';
import { dateTime, money } from '../format';
import { removeQueued, retryQueued, syncOfflineSales } from '../offline';
import { ReceiptView, printReceipt } from './ReceiptView';

/** Sales rung up offline that have not reached the server: send now, reprint, retry a refused one, or discard it (manager). */
export function OfflineQueueDialog({ open, onClose, queue, tenantId, online, canManage }: {
  open: boolean; onClose: () => void; queue: OfflineSale[]; tenantId: string; online: boolean; canManage: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const [viewing, setViewing] = useState<Sale | null>(null);
  const [discarding, setDiscarding] = useState<OfflineSale | null>(null);

  const syncNow = async () => {
    setBusy(true);
    const { synced, failed } = await syncOfflineSales(tenantId);
    setResult(synced || failed ? `${synced} sent${failed ? `, ${failed} refused` : ''}.` : online ? 'Nothing could be sent yet.' : 'Still offline.');
    setBusy(false);
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
        <DialogTitle>Sales waiting to sync</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">
              These sales were rung up while the till was offline and are kept on this device. They are sent automatically when the connection is back.
            </Typography>
            {result && <Alert severity="info" onClose={() => setResult('')}>{result}</Alert>}
            {queue.length === 0 && <Alert severity="success">Everything is synced.</Alert>}
            {queue.map((entry) => {
              const receipt = entry.receipt as unknown as Sale;
              return (
                <Box key={entry.key} sx={{ p: 1.5, border: '1px solid', borderColor: entry.status === 'FAILED' ? 'error.light' : 'divider', borderRadius: 2 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography fontWeight={700}>{receipt?.receiptNumber ?? entry.key}</Typography>
                      <Typography variant="caption" color="text.secondary">{dateTime(entry.createdAt)} · {receipt ? money(receipt.total, receipt.currency) : ''}</Typography>
                    </Box>
                    <Chip size="small" color={entry.status === 'FAILED' ? 'error' : 'warning'} label={entry.status === 'FAILED' ? 'Refused' : 'Waiting'} />
                  </Stack>
                  {entry.error && <Alert severity="error" sx={{ mt: 1, py: 0 }}>{entry.error}</Alert>}
                  <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                    {receipt && <Button size="small" onClick={() => setViewing(receipt)}>Receipt</Button>}
                    {entry.status === 'FAILED' && <Button size="small" onClick={() => retryQueued(tenantId, entry.key)}>Try again</Button>}
                    {entry.status === 'FAILED' && canManage && <Button size="small" color="error" onClick={() => setDiscarding(entry)}>Discard</Button>}
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Close</Button>
          <Button variant="contained" disabled={busy || !queue.some((q) => q.status === 'PENDING')} onClick={() => void syncNow()}>
            {busy ? 'Sending…' : 'Send now'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!viewing} onClose={() => setViewing(null)} maxWidth="xs" fullWidth>
        <DialogContent sx={{ bgcolor: '#F8FAFC' }}>{viewing && <ReceiptView sale={viewing} />}</DialogContent>
        <DialogActions sx={{ justifyContent: 'space-between', px: 3 }}>
          <Button onClick={printReceipt}>Print</Button>
          <Button variant="contained" onClick={() => setViewing(null)}>Done</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!discarding} onClose={() => setDiscarding(null)} maxWidth="xs">
        <DialogTitle>Discard this offline sale?</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">
            It is removed from this till and never reaches the server, so it will be missing from reports and the drawer count. Ring it up again first if the
            customer was charged.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDiscarding(null)}>Keep</Button>
          <Button color="error" variant="contained" onClick={() => { if (discarding) removeQueued(tenantId, discarding.key); setDiscarding(null); }}>Discard</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
