import { Navigate, Routes, Route } from 'react-router-dom';
import { Provider } from 'react-redux';
import { store } from '@ecommerce/shared-library';
import ProfilePage from './pages/ProfilePage';
import AdminUserList from './pages/AdminUserList';
import AddressBookPage from './pages/AddressBookPage';
import { MovedToSuperAdmin } from '@ecommerce/shared-library/src/ui/MovedToSuperAdmin';
import SecurityPage from './pages/SecurityPage';
import TeamAccessPage from './pages/TeamAccessPage';

function App() {
  return (
    <Provider store={store}>
      <Routes>
        <Route path="/" element={<ProfilePage />} />
        <Route path="/addresses" element={<AddressBookPage />} />
        <Route path="/admin" element={<AdminUserList />} />
        <Route path="/security" element={<SecurityPage />} />
        <Route path="/menu-access" element={<Navigate to="/profile/team" replace />} />
        {/* The client administrator gives members application access, roles, permissions and menu items
            (E-commerce Admin session; the server requires tenant:users.manage to change anything). */}
        <Route path="/team" element={<TeamAccessPage />} />
        {/* Business currency and display currencies; administrators change them (tenant:settings.manage). */}
        <Route path="/currency" element={<MovedToSuperAdmin screen="Currency Settings" />} />
      </Routes>
    </Provider>
  );
}

export default App;
