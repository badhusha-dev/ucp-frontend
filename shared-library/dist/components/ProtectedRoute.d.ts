import React from 'react';
interface ProtectedRouteProps {
    children: React.ReactNode;
    /** Roles that may open the screen; include ANY_SIGNED_IN ('*') for the user's own-account screens. */
    allowedRoles: string[];
    requiredPermission?: string;
}
export declare const ProtectedRoute: React.FC<ProtectedRouteProps>;
export {};
