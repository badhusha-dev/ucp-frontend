import { useEffect, useState, useMemo } from 'react';
import {
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  CircularProgress,
  Alert,
  Box,
  Container,
  Grid,
  Stack,
  Card,
  CardContent,
  Chip,
  TextField,
  InputAdornment,
  Avatar,
  IconButton,
  Tooltip,
  Button,
} from '@mui/material';
import {
  SearchRounded,
  ReceiptLongRounded,
  AttachMoneyRounded,
  CheckCircleRounded,
  HourglassEmptyRounded,
  AdminPanelSettingsRounded,
  RefreshRounded,
  AssignmentReturnRounded,
} from '@mui/icons-material';
import axios from 'axios';
import { formatMoney } from '@ecommerce/shared-library';

axios.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('jwt_token') : null;
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/** Orders paid or placed but not yet handed to a carrier. */
const PENDING_DISPATCH = ['PENDING', 'PLACED', 'CONFIRMED', 'PAYMENT_CONFIRMED', 'PROCESSING', 'READY_FOR_FULFILLMENT', 'PARTIALLY_FULFILLED'];

interface Order {
  id: number;
  userId: number;
  status: string;
  totalAmount: number;
  createdAt: string;
}

const STATUS_CONFIG: Record<string, { bg: string; color: string; border: string }> = {
  PENDING: { bg: '#FEF3C7', color: '#D97706', border: '#FCD34D' },
  PLACED: { bg: '#EEF2FF', color: '#4F46E5', border: '#C7D2FE' },
  SHIPPED: { bg: '#E0F2FE', color: '#0284C7', border: '#BAE6FD' },
  DELIVERED: { bg: '#ECFDF5', color: '#059669', border: '#A7F3D0' },
  CANCELLED: { bg: '#FEF2F2', color: '#DC2626', border: '#FECACA' },
};

export default function AdminOrderList() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loadError, setLoadError] = useState('');

  const fetchOrders = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await axios.get('/api/orders');
      const list: Order[] = Array.isArray(res.data) ? res.data : res.data?.content ?? [];
      // Newest first, so today's work is at the top.
      setOrders([...list].sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) || b.id - a.id));
    } catch (err: any) {
      setOrders([]);
      setLoadError(err?.response?.status === 403
        ? 'You do not have permission to see all orders.'
        : 'The orders could not be loaded. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  // Metrics
  const metrics = useMemo(() => {
    const totalRev = orders.reduce((sum, o) => sum + (o.status !== 'CANCELLED' ? o.totalAmount : 0), 0);
    const pendingCount = orders.filter((o) => PENDING_DISPATCH.includes(o.status)).length;
    const deliveredCount = orders.filter((o) => o.status === 'DELIVERED').length;
    return {
      revenue: totalRev,
      totalOrders: orders.length,
      pending: pendingCount,
      delivered: deliveredCount,
    };
  }, [orders]);

  // Every status that occurs, so no order is unreachable from the filter.
  const statusOptions = useMemo(() => ['ALL', ...Array.from(new Set(orders.map((o) => o.status))).sort()], [orders]);

  // Filtering
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchesSearch =
        o.id.toString().includes(searchQuery) ||
        o.userId.toString().includes(searchQuery);
      const matchesStatus = statusFilter === 'ALL' || o.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [orders, searchQuery, statusFilter]);

  return (
    <Box sx={{ bgcolor: '#F8FAFC', minHeight: '100vh', py: 5 }}>
      <Container maxWidth="xl">
        {/* Header Ribbon */}
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', md: 'center' }}
          spacing={2}
          sx={{ mb: 4 }}
        >
          <Box>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
              <Chip
                label="UNIVERSAL COMMERCE 2.0"
                size="small"
                sx={{
                  bgcolor: 'rgba(79, 70, 229, 0.1)',
                  color: '#4F46E5',
                  fontWeight: 800,
                  fontSize: '0.65rem',
                }}
              />
              <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 600 }}>
                &bull; Executive Operations Console
              </Typography>
            </Stack>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <AdminPanelSettingsRounded sx={{ color: '#4F46E5', fontSize: 32 }} />
              <Typography variant="h4" sx={{ fontWeight: 900, color: '#0F172A', letterSpacing: '-0.025em' }}>
                Universal Order Operations
              </Typography>
            </Stack>
            <Typography variant="body2" sx={{ color: '#64748B', mt: 0.5 }}>
              Monitor, track, and manage customer shipments across microservices with real-time lifecycle states.
            </Typography>
          </Box>
          <Tooltip title="Refresh Order Telemetry">
            <IconButton onClick={fetchOrders} sx={{ bgcolor: '#FFFFFF', border: '1px solid #E2E8F0' }}>
              <RefreshRounded />
            </IconButton>
          </Tooltip>
          <Button href="/orders/returns" variant="outlined" startIcon={<AssignmentReturnRounded />} sx={{ bgcolor: '#FFFFFF', whiteSpace: 'nowrap' }}>
            Returns & refunds
          </Button>
        </Stack>

        {/* Executive Metric Cards */}
        <Grid container spacing={3} sx={{ mb: 4 }}>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ borderRadius: 3.5, border: '1px solid #E2E8F0', bgcolor: '#FFFFFF' }}>
              <CardContent sx={{ p: 2.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Box>
                    <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>
                      Gross Platform Revenue
                    </Typography>
                    <Typography variant="h4" sx={{ fontWeight: 800, color: '#0F172A', mt: 0.5 }}>
                      {formatMoney(metrics.revenue)}
                    </Typography>
                  </Box>
                  <Box sx={{ p: 1.5, borderRadius: 2.5, bgcolor: '#ECFDF5', color: '#10B981' }}>
                    <AttachMoneyRounded />
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ borderRadius: 3.5, border: '1px solid #E2E8F0', bgcolor: '#FFFFFF' }}>
              <CardContent sx={{ p: 2.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Box>
                    <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>
                      Total Orders
                    </Typography>
                    <Typography variant="h4" sx={{ fontWeight: 800, color: '#0F172A', mt: 0.5 }}>
                      {metrics.totalOrders}
                    </Typography>
                  </Box>
                  <Box sx={{ p: 1.5, borderRadius: 2.5, bgcolor: '#EEF2FF', color: '#4F46E5' }}>
                    <ReceiptLongRounded />
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ borderRadius: 3.5, border: '1px solid #E2E8F0', bgcolor: '#FFFFFF' }}>
              <CardContent sx={{ p: 2.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Box>
                    <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>
                      Pending Dispatch
                    </Typography>
                    <Typography variant="h4" sx={{ fontWeight: 800, color: '#D97706', mt: 0.5 }}>
                      {metrics.pending}
                    </Typography>
                  </Box>
                  <Box sx={{ p: 1.5, borderRadius: 2.5, bgcolor: '#FEF3C7', color: '#D97706' }}>
                    <HourglassEmptyRounded />
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ borderRadius: 3.5, border: '1px solid #E2E8F0', bgcolor: '#FFFFFF' }}>
              <CardContent sx={{ p: 2.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Box>
                    <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>
                      Fulfilled & Delivered
                    </Typography>
                    <Typography variant="h4" sx={{ fontWeight: 800, color: '#059669', mt: 0.5 }}>
                      {metrics.delivered}
                    </Typography>
                  </Box>
                  <Box sx={{ p: 1.5, borderRadius: 2.5, bgcolor: '#ECFDF5', color: '#059669' }}>
                    <CheckCircleRounded />
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Toolbar & Filters */}
        <Paper
          elevation={0}
          sx={{
            p: 2.5,
            mb: 3,
            borderRadius: 3,
            border: '1px solid #E2E8F0',
            bgcolor: '#FFFFFF',
          }}
        >
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={5}>
              <TextField
                fullWidth
                size="small"
                placeholder="Search by Order ID (#10421) or Customer User ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchRounded sx={{ color: '#94A3B8' }} />
                    </InputAdornment>
                  ),
                  sx: { borderRadius: 2 },
                }}
              />
            </Grid>

            <Grid item xs={12} md={7}>
              <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', py: 0.5 }}>
                {statusOptions.map((st) => (
                  <Chip
                    key={st}
                    label={st}
                    clickable
                    onClick={() => setStatusFilter(st)}
                    sx={{
                      fontWeight: 700,
                      borderRadius: 2,
                      bgcolor: statusFilter === st ? '#4F46E5' : '#F1F5F9',
                      color: statusFilter === st ? '#FFFFFF' : '#475569',
                      '&:hover': { bgcolor: statusFilter === st ? '#4338CA' : '#E2E8F0' },
                    }}
                  />
                ))}
              </Stack>
            </Grid>
          </Grid>
        </Paper>

        {/* Orders Table */}
        <TableContainer
          component={Paper}
          elevation={0}
          sx={{
            borderRadius: 3.5,
            border: '1px solid #E2E8F0',
            bgcolor: '#FFFFFF',
            overflow: 'hidden',
          }}
        >
          {loadError && (
            <Alert severity="error" sx={{ m: 2 }} action={<Button color="inherit" size="small" onClick={fetchOrders}>Retry</Button>}>{loadError}</Alert>
          )}
          {loading ? (
            <Box sx={{ py: 8, textAlign: 'center' }}>
              <CircularProgress sx={{ color: '#4F46E5' }} />
            </Box>
          ) : (
            <Table>
              <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700, color: '#475569' }}>ORDER ID</TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#475569' }}>CUSTOMER</TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#475569' }}>DATE</TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#475569' }}>AMOUNT</TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#475569' }}>CURRENT STATUS</TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#475569', textAlign: 'right' }}>
                    ACTION
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredOrders.map((order) => {
                  const style = STATUS_CONFIG[order.status] || STATUS_CONFIG.PENDING;

                  return (
                    <TableRow
                      key={order.id}
                      hover
                      sx={{ '&:last-child td, &:last-child th': { border: 0 } }}
                    >
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 800, color: '#4F46E5' }}>
                          #ORD-{order.id}
                        </Typography>
                      </TableCell>

                      <TableCell>
                        <Stack direction="row" spacing={1.5} alignItems="center">
                          <Avatar sx={{ width: 32, height: 32, bgcolor: '#EEF2FF', color: '#4F46E5', fontSize: '0.8rem', fontWeight: 700 }}>
                            U{order.userId}
                          </Avatar>
                          <Typography variant="body2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                            Customer #{order.userId}
                          </Typography>
                        </Stack>
                      </TableCell>

                      <TableCell>
                        <Typography variant="body2" sx={{ color: '#64748B' }}>
                          {new Date(order.createdAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </Typography>
                      </TableCell>

                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 800, color: '#0F172A' }}>
                          {formatMoney(order.totalAmount)}
                        </Typography>
                      </TableCell>

                      <TableCell>
                        <Chip
                          label={order.status}
                          size="small"
                          sx={{
                            fontWeight: 700,
                            bgcolor: style.bg,
                            color: style.color,
                            border: `1px solid ${style.border}`,
                            borderRadius: 1.5,
                          }}
                        />
                      </TableCell>

                      <TableCell align="right">
                        <Button size="small" variant="outlined" href={`/orders/control?order=${order.id}`}
                          aria-label={`Open order ${order.id} in Order Management`} sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700 }}>
                          Open order
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}

                {filteredOrders.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 6, color: '#94A3B8' }}>
                      <ReceiptLongRounded sx={{ fontSize: 40, mb: 1, color: '#CBD5E1' }} />
                      <Typography variant="body1" sx={{ fontWeight: 600, color: '#64748B' }}>
                        No orders match the selected criteria.
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </TableContainer>
      </Container>
    </Box>
  );
}
