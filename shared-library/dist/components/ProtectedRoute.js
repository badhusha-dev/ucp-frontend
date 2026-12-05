import { jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
import { Navigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { routeAllowed } from '../auth/routeAccess';
export const ProtectedRoute = ({ children, allowedRoles, requiredPermission }) => {
    const { isAuthenticated, user } = useSelector((state) => state.auth);
    const location = useLocation();
    if (!isAuthenticated || !user) {
        return _jsx(Navigate, { to: "/login", state: { from: location }, replace: true });
    }
    if (!routeAllowed(user, allowedRoles, requiredPermission)) {
        return _jsx(Navigate, { to: "/unauthorized", replace: true });
    }
    return _jsx(_Fragment, { children: children });
};
