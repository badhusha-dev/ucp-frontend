import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, IconButton, Stack, Tab, Tabs, Tooltip, Typography } from '@mui/material';
import {
  CloudDoneRounded, CloudOffRounded, FullscreenExitRounded, FullscreenRounded, Inventory2Outlined, InsightsRounded, PointOfSaleRounded,
  ReceiptLongRounded, RestaurantMenuRounded, SettingsRounded, StorefrontRounded, TableRestaurantRounded, TimerOutlined,
} from '@mui/icons-material';
import { ProductCatalogManager } from '@ecommerce/shared-library/src/ui/ProductCatalogManager';
import { roleLabel } from '@ecommerce/shared-library';
import { ErrorState, LoadingState } from '@ecommerce/shared-library/src/ui/StateViews';
import { PosApiError, posApi, posCatalogApi, type Me, type TableOrder } from './api';
import { SCREEN_LABELS, offlineCounts, screensFor, type ScreenKey } from './posModel';
import { cacheMe, cachedMe, syncOfflineSales, useOfflineQueue } from './offline';
import { useOnline } from './connection';
import { OfflineQueueDialog } from './components/OfflineQueueDialog';
import { KitchenScreen, TablesScreen } from './screens/RestaurantScreens';
import { time } from './format';
import { OpenShiftCard } from './components/OpenShiftCard';
import { SellScreen } from './screens/SellScreen';
import { ShiftScreen } from './screens/ShiftScreen';
import { ReceiptsScreen } from './screens/ReceiptsScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { SettingsScreen } from './screens/SettingsScreen';

const ICONS: Record<ScreenKey, React.ReactElement> = {
  sell: <PointOfSaleRounded fontSize="small" />, tables: <TableRestaurantRounded fontSize="small" />, kitchen: <RestaurantMenuRounded fontSize="small" />,
  receipts: <ReceiptLongRounded fontSize="small" />, shift: <TimerOutlined fontSize="small" />,
  products: <Inventory2Outlined fontSize="small" />,
  reports: <InsightsRounded fontSize="small" />, settings: <SettingsRounded fontSize="small" />,
};

/** The Point of Sale workspace: the till and the screens a cashier, supervisor or store manager needs. */
export function PosApp() {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState('');
  const [screen, setScreen] = useState<ScreenKey>('sell');
  const [fullscreen, setFullscreen] = useState(false);
  const [usingSaved, setUsingSaved] = useState(false);
  const [billOrder, setBillOrder] = useState<TableOrder | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const online = useOnline();
  const queue = useOfflineQueue(me?.tenantId);
  const { pending, failed } = offlineCounts(queue);

  const load = useCallback(async () => {
    const pick = (next: Me) => setScreen((current) => {
      const screens = screensFor(next.permissions, !!next.settings.restaurantMode);
      return screens.includes(current) ? current : screens[0];
    });
    try {
      const next = await posApi.me();
      setMe(next);
      setError('');
      setUsingSaved(false);
      cacheMe(next);
      pick(next);
    } catch (cause) {
      // Offline: open the till with what it knew last time, so selling can go on.
      const saved = cause instanceof PosApiError && [0, 502, 503, 504].includes(cause.status) ? cachedMe() : null;
      if (saved) { setMe((current) => current ?? saved); setUsingSaved(true); setError(''); pick(saved); }
      else setError(cause instanceof Error ? cause.message : 'Point of Sale could not be loaded.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  // Back online: refresh the till and send sales kept offline; keep trying every 20 seconds while any are waiting.
  useEffect(() => {
    if (!online) return;
    if (usingSaved) void load();
    if (!me || pending === 0) return;
    void syncOfflineSales(me.tenantId).then(({ synced }) => { if (synced) void load(); });
    const timer = window.setInterval(() => { void syncOfflineSales(me.tenantId); }, 20000);
    return () => window.clearInterval(timer);
  }, [online, me?.tenantId, pending, usingSaved, load]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  if (error && !me) return <Box sx={{ p: 3 }}><ErrorState message={error} onRetry={() => void load()} title="Point of Sale is not available" /></Box>;
  if (!me) return <Box sx={{ p: 3 }}><LoadingState layout="cards" rows={4} label="Opening Point of Sale" /></Box>;

  const can = (permission: string) => me.permissions.includes(permission) || me.permissions.includes('*');
  const screens = screensFor(me.permissions, !!me.settings.restaurantMode);
  const shift = me.currentShift;
  const storeName = me.settings.receiptHeader?.split('\n')[0]?.trim() || 'Point of Sale';

  return (
    <Box sx={{ bgcolor: '#F4F6FB', minHeight: 'calc(100vh - 110px)', px: { xs: 1.5, md: 2.5 }, py: 2 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} alignItems={{ md: 'center' }} justifyContent="space-between" gap={1.5} sx={{ mb: 2 }}>
        <Stack direction="row" alignItems="center" spacing={1.5}>
          <Box sx={{ width: 42, height: 42, borderRadius: 2.5, display: 'grid', placeItems: 'center', color: '#fff', background: 'linear-gradient(135deg,#4F46E5,#7C3AED)' }}>
            <StorefrontRounded />
          </Box>
          <Box>
            <Typography fontWeight={800} fontSize={18} lineHeight={1.2}>{storeName}</Typography>
            <Typography variant="caption" color="text.secondary">{me.email} · {roleLabel(me.role) || me.role}</Typography>
          </Box>
        </Stack>
        <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
          {online
            ? (pending + failed > 0 && <Chip color={failed ? 'error' : 'warning'} icon={<CloudDoneRounded />} onClick={() => setQueueOpen(true)}
                label={failed ? `${failed} offline sale${failed === 1 ? '' : 's'} need attention` : `Syncing ${pending} offline sale${pending === 1 ? '' : 's'}`} />)
            : <Chip color="warning" icon={<CloudOffRounded />} onClick={() => setQueueOpen(true)}
                label={`Offline${pending ? ` · ${pending} sale${pending === 1 ? '' : 's'} waiting` : ''}`} />}
          {shift
            ? <Chip color="success" variant="outlined" label={`${shift.registerName} · shift since ${time(shift.openedAt)}`} />
            : <Chip variant="outlined" label="No open shift" />}
          <Tooltip title={fullscreen ? 'Leave full screen' : 'Full screen for the till'}>
            <IconButton onClick={toggleFullscreen} aria-label={fullscreen ? 'Leave full screen' : 'Full screen'}>
              {fullscreen ? <FullscreenExitRounded /> : <FullscreenRounded />}
            </IconButton>
          </Tooltip>
        </Stack>
      </Stack>

      <Tabs value={screen} onChange={(_, value: ScreenKey) => setScreen(value)} variant="scrollable" scrollButtons={false} aria-label="Point of Sale screens"
        sx={{ mb: 2, minHeight: 44, '& .MuiTab-root': { minHeight: 44, fontWeight: 700 }, borderBottom: '1px solid', borderColor: 'divider' }}>
        {screens.map((key) => <Tab key={key} value={key} label={SCREEN_LABELS[key]} icon={ICONS[key]} iconPosition="start" />)}
      </Tabs>

      {!online && (
        <Alert severity="warning" icon={<CloudOffRounded />} sx={{ mb: 2 }}
          action={pending > 0 ? <Button color="inherit" size="small" onClick={() => setQueueOpen(true)}>View</Button> : undefined}>
          The till is offline. You can keep selling: sales are saved on this device and sent when the connection is back.
          {usingSaved ? ' Settings shown are from the last time the till was online.' : ''}
        </Alert>
      )}

      {screen === 'sell' && (shift
        ? <SellScreen me={me} can={can} onSaleCompleted={() => undefined} billOrder={billOrder} onBillDone={() => setBillOrder(null)} />
        : <OpenShiftCard registers={me.registers} canOpen={can('pos:shift') && online} currency={me.settings.currency} onOpened={() => void load()} />)}
      {screen === 'tables' && <TablesScreen me={me} can={can} onBill={(order) => { setBillOrder(order); setScreen('sell'); }} />}
      {screen === 'kitchen' && <KitchenScreen />}
      {screen === 'receipts' && <ReceiptsScreen me={me} can={can} hasOpenShift={!!shift} />}
      {screen === 'shift' && <ShiftScreen me={me} can={can} onShiftChanged={() => void load()} offlineWaiting={pending + failed} />}
      {screen === 'products' && (
        <ProductCatalogManager api={posCatalogApi} canManage={can('pos:manage')} canManageStock={can('pos:manage')} currency={me.settings.currency}
          title="Products" subtitle="Add products with photos, prices and stock. They show on the till straight away and on the storefront too." />
      )}
      {screen === 'reports' && <ReportsScreen me={me} can={can} />}
      {screen === 'settings' && <SettingsScreen me={me} onSaved={() => void load()} />}
      <OfflineQueueDialog open={queueOpen} onClose={() => setQueueOpen(false)} queue={queue} tenantId={me.tenantId} online={online} canManage={can('pos:manage')} />
    </Box>
  );
}
