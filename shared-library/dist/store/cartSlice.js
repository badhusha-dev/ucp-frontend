import { createSlice } from '@reduxjs/toolkit';
/** localStorage key for the shopper's cart, kept until checkout or "clear cart" empties it. */
export const CART_STORAGE_KEY = 'ucp_cart_v1';
function browserStorage() {
    try {
        return typeof window !== 'undefined' && window.localStorage ? window.localStorage : undefined;
    }
    catch {
        return undefined; // storage blocked (privacy mode, sandboxed iframe)
    }
}
function withTotals(items) {
    return {
        items,
        totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
        totalAmount: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    };
}
/** The saved cart, or an empty one when nothing (or nothing valid) is stored. Totals are recomputed from the items. */
export function loadCartState(storage = browserStorage()) {
    try {
        const raw = storage?.getItem(CART_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        const items = (Array.isArray(parsed?.items) ? parsed.items : [])
            .filter((i) => Number.isFinite(i?.productId) && Number.isFinite(i?.price) && Number.isInteger(i?.quantity) && i.quantity > 0)
            .map((i) => ({ productId: i.productId, name: String(i.name ?? ''), price: i.price, quantity: i.quantity,
            ...(typeof i.sku === 'string' && i.sku ? { sku: i.sku } : {}), ...(typeof i.imageUrl === 'string' && i.imageUrl ? { imageUrl: i.imageUrl } : {}) }));
        return withTotals(items);
    }
    catch {
        return withTotals([]);
    }
}
/** Saves the cart so a reload, a new tab or a closed browser does not lose it before the cart page syncs it. */
export function saveCartState(state, storage = browserStorage()) {
    try {
        storage?.setItem(CART_STORAGE_KEY, JSON.stringify({ items: state.items }));
    }
    catch {
        // quota exceeded or storage blocked: the cart still works for this page view
    }
}
const initialState = () => loadCartState();
const cartSlice = createSlice({
    name: 'cart',
    initialState,
    reducers: {
        addToCart(state, action) {
            const newItem = action.payload;
            const existingItem = state.items.find(item => item.productId === newItem.productId);
            state.totalQuantity++;
            state.totalAmount += newItem.price;
            if (!existingItem) {
                state.items.push({
                    productId: newItem.productId,
                    name: newItem.name,
                    price: newItem.price,
                    quantity: 1,
                    ...(newItem.sku ? { sku: newItem.sku } : {}),
                    ...(newItem.imageUrl ? { imageUrl: newItem.imageUrl } : {}),
                });
            }
            else {
                existingItem.quantity++;
            }
        },
        removeFromCart(state, action) {
            const id = action.payload;
            const existingItem = state.items.find(item => item.productId === id);
            if (existingItem) {
                state.totalQuantity--;
                state.totalAmount -= existingItem.price;
                if (existingItem.quantity === 1) {
                    state.items = state.items.filter(item => item.productId !== id);
                }
                else {
                    existingItem.quantity--;
                }
            }
        },
        clearCart(state) {
            state.items = [];
            state.totalQuantity = 0;
            state.totalAmount = 0;
        },
        updateQuantity(state, action) {
            const { productId, quantity } = action.payload;
            const existingItem = state.items.find(item => item.productId === productId);
            if (existingItem) {
                if (quantity <= 0) {
                    state.totalQuantity -= existingItem.quantity;
                    state.totalAmount -= existingItem.price * existingItem.quantity;
                    state.items = state.items.filter(item => item.productId !== productId);
                }
                else {
                    const diff = quantity - existingItem.quantity;
                    existingItem.quantity = quantity;
                    state.totalQuantity += diff;
                    state.totalAmount += existingItem.price * diff;
                }
            }
        }
    }
});
export const { addToCart, removeFromCart, clearCart, updateQuantity } = cartSlice.actions;
export default cartSlice.reducer;
