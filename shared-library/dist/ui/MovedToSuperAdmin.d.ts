/** The Super Admin portal's address: VITE_SUPER_ADMIN_URL, or port 3013 on this host when run locally. */
export declare function superAdminPortalUrl(env?: Record<string, string | undefined>, loc?: {
    protocol: string;
    hostname: string;
}): string;
export declare function MovedToSuperAdmin({ screen }: {
    screen: string;
}): import("react").JSX.Element;
