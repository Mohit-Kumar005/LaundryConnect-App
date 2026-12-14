import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/dashboard/DashboardShell";
import { AdminPage } from "@/components/dashboard/admin-shared";
import { adminUsersQuery, setUserActive } from "@/lib/admin";
import { ROLE_LABELS } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => ({
    meta: [
      { title: "User management | LaundryConnect" },
      { name: "description", content: "Review marketplace accounts, their roles and activation state." },
    ],
  }),
  component: AdminUsers,
});

function AdminUsers() {
  const queryClient = useQueryClient();
  const users = useQuery(adminUsersQuery);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function toggle(userId: string, isActive: boolean) {
    setBusy(userId);
    try {
      await setUserActive(userId, isActive);
      toast.success(isActive ? "Account reactivated" : "Account deactivated");
      await queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update this account");
    } finally {
      setBusy(null);
    }
  }

  const term = search.trim().toLowerCase();
  const rows = (users.data ?? []).filter(
    (u) => !term || u.full_name.toLowerCase().includes(term) || (u.phone ?? "").includes(term),
  );

  return (
    <AdminPage title="Users">
      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by name or phone"
        className="max-w-sm"
      />

      <div className="mt-6 space-y-3">
        {users.isLoading ? <p className="text-sm text-muted-foreground">Loading accounts…</p> : null}
        {!users.isLoading && rows.length === 0 ? (
          <EmptyState title="No accounts found" body="Try a different search term." />
        ) : null}
        {rows.map((u) => (
          <div key={u.id} className="card-surface flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0">
              <p className="truncate font-medium">{u.full_name || "Unnamed user"}</p>
              <p className="text-xs text-muted-foreground">
                {u.phone ?? "no phone"} · joined {u.created_at.slice(0, 10)}
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {u.roles.map((r) => (
                <Badge key={r} variant="secondary">
                  {ROLE_LABELS[r]}
                </Badge>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Badge variant={u.is_active ? "outline" : "destructive"}>{u.is_active ? "Active" : "Disabled"}</Badge>
              <Button size="sm" variant="outline" disabled={busy === u.id} onClick={() => void toggle(u.id, !u.is_active)}>
                {u.is_active ? "Deactivate" : "Reactivate"}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </AdminPage>
  );
}
