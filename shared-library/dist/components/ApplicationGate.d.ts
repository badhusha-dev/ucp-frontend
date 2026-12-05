import React from 'react';
import type { ApplicationCode } from '../config/applicationRegistry';
import { type ApplicationSession } from '../auth/applicationSession';
interface ApplicationGateProps {
    applicationCode: ApplicationCode;
    applicationName: string;
    children: React.ReactNode;
}
/**
 * Shows its children only with a valid session for this application (a tenant-scoped token). A signed-in person picks
 * one of their workspaces that grants the application and opens it without typing a password again (token exchange);
 * otherwise they enter the client workspace and credentials. The session lives in sessionStorage, so every screen of
 * the same application shares it until the browser session ends or they switch workspace.
 */
export declare function ApplicationGate({ applicationCode, applicationName, children }: ApplicationGateProps): React.JSX.Element;
interface ApplicationSignInProps {
    applicationCode: ApplicationCode;
    applicationName: string;
    onAuthenticated: (session: ApplicationSession) => void;
}
export declare function ApplicationSignIn({ applicationCode, applicationName, onAuthenticated }: ApplicationSignInProps): React.JSX.Element;
export {};
