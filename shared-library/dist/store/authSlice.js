import { createSlice } from '@reduxjs/toolkit';
import { jwtDecode } from 'jwt-decode';
/**
 * The sign-in token carries the store's currency; remember it for this browser session (same keys as ui/money.ts and
 * applicationSession.ts) so every screen shows money in it. Written directly so this module has no runtime imports.
 */
function rememberCurrency(decoded) {
    const claims = (decoded ?? {});
    if (typeof claims.currency !== 'string' || !/^[A-Z]{3}$/.test(claims.currency))
        return;
    try {
        const store = globalThis.sessionStorage;
        store?.setItem('ucp.currency', claims.currency);
        store?.setItem('ucp.currency.rates', JSON.stringify(claims.display_rates && typeof claims.display_rates === 'object' ? claims.display_rates : {}));
    }
    catch {
        // storage blocked: screens fall back to their default currency
    }
}
const getInitialAuth = () => {
    try {
        if (typeof window === 'undefined' || !window.localStorage) {
            return { token: null, user: null, isAuthenticated: false };
        }
        const token = localStorage.getItem('jwt_token');
        if (!token) {
            return { token: null, user: null, isAuthenticated: false };
        }
        const decoded = jwtDecode(token);
        // Expired check (buffer 5 seconds)
        if (decoded.exp && decoded.exp * 1000 < Date.now() + 5000) {
            localStorage.removeItem('jwt_token');
            return { token: null, user: null, isAuthenticated: false };
        }
        rememberCurrency(decoded);
        return {
            token,
            user: decoded,
            isAuthenticated: true,
        };
    }
    catch (err) {
        console.warn('Error reading or decoding auth token from storage:', err);
        try {
            localStorage.removeItem('jwt_token');
        }
        catch { }
        return { token: null, user: null, isAuthenticated: false };
    }
};
const initialState = getInitialAuth();
const authSlice = createSlice({
    name: 'auth',
    initialState,
    reducers: {
        loginSuccess: (state, action) => {
            try {
                const decoded = jwtDecode(action.payload);
                state.token = action.payload;
                state.user = decoded;
                state.isAuthenticated = true;
                rememberCurrency(decoded);
                if (typeof window !== 'undefined' && window.localStorage) {
                    localStorage.setItem('jwt_token', action.payload);
                }
            }
            catch (err) {
                console.error('Failed to decode JWT token:', err);
            }
        },
        logout: (state) => {
            state.token = null;
            state.user = null;
            state.isAuthenticated = false;
            try {
                if (typeof window !== 'undefined' && window.localStorage) {
                    localStorage.removeItem('jwt_token');
                }
            }
            catch { }
        },
    },
});
export const { loginSuccess, logout } = authSlice.actions;
export default authSlice.reducer;
