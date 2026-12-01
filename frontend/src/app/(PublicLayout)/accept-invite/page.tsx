import { InviteAcceptForm } from "@/features/auth/components/invite-accept-form";

export const metadata = {
  title: "Account setup | Basha Desk",
  robots: { index: false, follow: false },
};

export default function AcceptInvitePage() {
  return <InviteAcceptForm />;
}
