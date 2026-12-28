import { CallProvider } from "@/components/call/call-provider";
import { LiveRefresh } from "@/components/layout/live-refresh";
import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireUser();
  const { id, username, display_name, avatar_path } = profile;
  return (
    <AppShell me={{ id, username, display_name, avatar_path }} showPresence={profile.show_presence}>
      <LiveRefresh />
      <CallProvider userId={id}>{children}</CallProvider>
    </AppShell>
  );
}
