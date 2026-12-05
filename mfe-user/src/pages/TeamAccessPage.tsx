import { ApplicationGate } from '@ecommerce/shared-library';
import TeamPage from './TeamPage';

/**
 * The client administrator's own team screen: each member's application access, roles, extra permissions and
 * Operations menu. Runs on the client's E-commerce Admin session; the server requires tenant:users.manage to change
 * anything. Adding and suspending members, custom roles and the audit log stay in the Super Admin portal.
 */
export default function TeamAccessPage() {
  return (
    <ApplicationGate applicationCode="ECOMMERCE_ADMIN" applicationName="E-commerce Admin">
      <TeamPage variant="client" />
    </ApplicationGate>
  );
}
