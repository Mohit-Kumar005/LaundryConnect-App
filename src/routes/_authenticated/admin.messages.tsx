import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Mail, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/dashboard/DashboardShell";
import { AdminPage } from "@/components/dashboard/admin-shared";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin/messages")({
  head: () => ({
    meta: [
      { title: "Support inbox | LaundryConnect" },
      { name: "description", content: "Read and resolve messages sent through the LaundryConnect contact page." },
    ],
  }),
  component: AdminMessages,
});

interface MessageRow {
  id: string;
  name: string;
  email: string;
  message: string;
  is_resolved: boolean;
  created_at: string;
}

const KEY = ["admin", "messages"];

function AdminMessages() {
  const [showResolved, setShowResolved] = useState(false);
  const queryClient = useQueryClient();
  const { data = [], isLoading } = useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<MessageRow[]> => {
      const { data, error } = await supabase
        .from("contact_messages")
        .select("id, name, email, message, is_resolved, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as MessageRow[];
    },
  });

  const toggle = useMutation({
    mutationFn: async (m: MessageRow) => {
      const { error } = await supabase
        .from("contact_messages")
        .update({ is_resolved: !m.is_resolved })
        .eq("id", m.id);
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: KEY }),
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("contact_messages").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Message deleted");
      void queryClient.invalidateQueries({ queryKey: KEY });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const open = data.filter((m) => !m.is_resolved).length;
  const rows = showResolved ? data : data.filter((m) => !m.is_resolved);

  return (
    <AdminPage title="Messages">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={!showResolved ? "default" : "outline"} onClick={() => setShowResolved(false)}>
          Open ({open})
        </Button>
        <Button size="sm" variant={showResolved ? "default" : "outline"} onClick={() => setShowResolved(true)}>
          All ({data.length})
        </Button>
      </div>

      <div className="mt-6 space-y-3">
        {isLoading ? <p className="text-sm text-muted-foreground">Loading messages…</p> : null}
        {!isLoading && rows.length === 0 ? (
          <EmptyState title="Inbox is clear" body="Messages sent from the contact page will appear here." />
        ) : null}
        {rows.map((m) => (
          <article key={m.id} className="card-surface p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{m.name}</span>
              <a href={`mailto:${m.email}`} className="flex items-center gap-1 text-primary hover:underline">
                <Mail className="size-3.5" /> {m.email}
              </a>
              {m.is_resolved ? <Badge variant="secondary">Resolved</Badge> : <Badge>Open</Badge>}
              <span className="ml-auto text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()}</span>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{m.message}</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" disabled={toggle.isPending} onClick={() => toggle.mutate(m)}>
                {m.is_resolved ? "Reopen" : "Mark resolved"}
              </Button>
              <Button size="sm" variant="ghost" disabled={remove.isPending} onClick={() => remove.mutate(m.id)}>
                <Trash2 className="size-4" /> Delete
              </Button>
            </div>
          </article>
        ))}
      </div>
    </AdminPage>
  );
}
