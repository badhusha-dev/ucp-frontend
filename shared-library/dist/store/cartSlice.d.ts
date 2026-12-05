export interface CartItem {
    productId: number;
    name: string;
    price: number;
    quantity: number;
    /** The product's SKU and picture, shown in the basket; optional (older saved carts do not have them). */
    sku?: string | null;
    imageUrl?: string | null;
}
export interface CartState {
    items: CartItem[];
    totalQuantity: number;
    totalAmount: number;
}
/** localStorage key for the shopper's cart, kept until checkout or "clear cart" empties it. */
export declare const CART_STORAGE_KEY = "ucp_cart_v1";
type CartStorage = Pick<Storage, 'getItem' | 'setItem'>;
/** The saved cart, or an empty one when nothing (or nothing valid) is stored. Totals are recomputed from the items. */
export declare function loadCartState(storage?: CartStorage | undefined): CartState;
/** Saves the cart so a reload, a new tab or a closed browser does not lose it before the cart page syncs it. */
export declare function saveCartState(state: CartState, storage?: CartStorage | undefined): void;
export declare const addToCart: import("@reduxjs/toolkit").ActionCreatorWithPayload<Omit<CartItem, "quantity">, "cart/addToCart">, removeFromCart: import("@reduxjs/toolkit").ActionCreatorWithPayload<number, "cart/removeFromCart">, clearCart: import("@reduxjs/toolkit").ActionCreatorWithoutPayload<"cart/clearCart">, updateQuantity: import("@reduxjs/toolkit").ActionCreatorWithPayload<{
    productId: number;
    quantity: number;
}, "cart/updateQuantity">;
declare const _default: import("redux").Reducer<CartState>;
export default _default;
