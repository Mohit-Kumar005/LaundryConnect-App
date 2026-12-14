import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/lib/i18n";

interface ChatMessage {
  id: string;
  order_id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

/**
 * Per-order chat between the customer and the shop. Access and sending are
 * enforced by row-level security on order_messages; updates arrive live.
 */
export function OrderChat({ orderId, heading }: { orderId: string; heading?: string }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: messages } = useQuery({
    queryKey: ["order-messages", orderId],
    queryFn: async (): Promise<ChatMessage[]> => {
      const { data, error } = await supabase
        .from("order_messages")
        .select("id, order_id, sender_id, body, created_at")
        .eq("order_id", orderId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as ChatMessage[];
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel(`order-chat-${orderId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "order_messages", filter: `order_id=eq.${orderId}` },
        () => {
          queryClient.invalidateQueries({ queryKey: ["order-messages", orderId] });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [orderId, queryClient]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages?.length]);

  async function send() {
    const body = draft.trim();
    if (!body || !user) return;
    setSending(true);
    setError(null);
    const { error } = await supabase
      .from("order_messages")
      .insert({ order_id: orderId, sender_id: user.id, body });
    setSending(false);
    if (error) {
      setError(t("chat.sendFailed"));
      return;
    }
    setDraft("");
    queryClient.invalidateQueries({ queryKey: ["order-messages", orderId] });
  }

  return (
    <section className="card-surface flex flex-col p-5">
      <h2 className="font-semibold">{heading ?? t("chat.heading")}</h2>
      <div className="mt-3 max-h-72 flex-1 space-y-2 overflow-y-auto pr-1">
        {(messages ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("chat.empty")}
          </p>
        ) : (
          (messages ?? []).map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                    mine ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className={`mt-0.5 text-[10px] ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                    {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>
      {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("chat.placeholder")}
          maxLength={2000}
          aria-label={t("chat.heading")}
        />
        <Button type="submit" size="icon" disabled={sending || !draft.trim()} aria-label={t("chat.send")}>
          <Send className="size-4" />
        </Button>
      </form>
    </section>
  );
}
