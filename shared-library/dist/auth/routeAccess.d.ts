export declare const ANY_SIGNED_IN = "*";
export type RouteUser = {
    role: string;
    permissions?: string[] | null;
};
/**
 * allowedRoles may contain ANY_SIGNED_IN for screens about the user's own account (profile, cart, orders): every
 * signed-in person may open them whatever their platform role, since services only return the caller's own records.
 */
export declare function routeAllowed(user: RouteUser, allowedRoles: string[], requiredPermission?: string): boolean;
