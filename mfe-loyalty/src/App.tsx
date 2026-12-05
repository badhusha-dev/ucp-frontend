import { ApplicationGate } from '@ecommerce/shared-library';
import React from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';
import { Box, Button, Container, Paper, Tab, Tabs, Typography } from '@mui/material';
import LoyaltyDashboardPage from './pages/LoyaltyDashboardPage';
import LoyaltyAdminPage from './pages/LoyaltyAdminPage';

function signedInRole(): string {
  try {
    const payload = (localStorage.getItem('jwt_token') || '').split('.')[1];
    if (!payload) return '';
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return String(claims?.role || '').replace(/^ROLE_/, '').toUpperCase();
  } catch {
    return '';
  }
}

export default function App() {
  const navigate = useNavigate();
  const admin = window.location.pathname.includes('/admin');
  // Loyalty administration is for staff; shoppers only see their own rewards. (This app does not share the shell's
  // Redux store, so the role comes from the sign-in token; the server still checks every request.)
  const isStaff = ['ADMIN', 'MANAGER', 'SUPER_ADMIN'].includes(signedInRole());
  return <Container maxWidth="lg" sx={{ py: 3 }}>
    <Paper sx={{ p: 2, mb: 3, borderRadius: 3 }}>
      <Box display="flex" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={2}>
        <Box><Typography variant="h4" component="h1" fontWeight={800}>Rewards & Loyalty</Typography><Typography color="text.secondary">Track points, membership tier, and rewards.</Typography></Box>
        {isStaff && <Button variant="outlined" onClick={() => navigate(admin ? '/loyalty' : '/loyalty/admin')}>{admin ? 'My rewards' : 'Loyalty administration'}</Button>}
      </Box>
      {isStaff && <Tabs value={admin ? 1 : 0} onChange={(_, value) => navigate(value ? '/loyalty/admin' : '/loyalty')} sx={{ mt: 2 }}>
        <Tab label="My rewards" /><Tab label="Administration" />
      </Tabs>}
    </Paper>
    <Routes>
      <Route path="/admin" element={<ApplicationGate applicationCode="ECOMMERCE_ADMIN" applicationName="E-commerce Admin"><LoyaltyAdminPage /></ApplicationGate>} />
      <Route path="*" element={<LoyaltyDashboardPage />} />
    </Routes>
  </Container>;
}
