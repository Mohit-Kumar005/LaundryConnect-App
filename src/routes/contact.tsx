import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Mail, MapPin, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PublicShell } from "@/components/site/PublicShell";
import { supabase } from "@/integrations/supabase/client";

const schema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(100),
  email: z.string().trim().email("Enter a valid email").max(255),
  message: z.string().trim().min(10, "Tell us a little more").max(1000),
});

type Values = z.infer<typeof schema>;

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact LaundryConnect support" },
      {
        name: "description",
        content: "Questions about an order, vendor onboarding or delivery partnerships? Reach the LaundryConnect team.",
      },
      { property: "og:title", content: "Contact LaundryConnect" },
      { property: "og:description", content: "Get in touch about orders, vendor onboarding or partnerships." },
    ],
  }),
  component: ContactPage,
});

function ContactPage() {
  const [sending, setSending] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Values>({ defaultValues: { name: "", email: "", message: "" } });

  const onSubmit = handleSubmit(async (raw) => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check the form");
      return;
    }
    setSending(true);
    const { error } = await supabase.from("contact_messages").insert(parsed.data);
    setSending(false);
    if (error) {
      toast.error("Could not send your message. Please try again.");
      return;
    }
    reset();
    toast.success("Thanks! Our team will get back to you shortly.");
  });

  return (
    <PublicShell>
      <div className="border-b border-border bg-hero">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h1 className="text-3xl font-semibold sm:text-4xl">Contact us</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Support for customers, vendors and delivery partners.
          </p>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-12 lg:grid-cols-[1fr_320px]">
        <form onSubmit={onSubmit} className="card-surface space-y-4 p-6">
          <div className="space-y-1.5">
            <Label>Your name</Label>
            <Input placeholder="Aarav Sharma" maxLength={100} {...register("name")} />
            {errors.name ? <p className="text-xs text-destructive">{errors.name.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input type="email" placeholder="you@example.com" maxLength={255} {...register("email")} />
            {errors.email ? <p className="text-xs text-destructive">{errors.email.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label>Message</Label>
            <Textarea rows={6} maxLength={1000} placeholder="How can we help?" {...register("message")} />
            {errors.message ? <p className="text-xs text-destructive">{errors.message.message}</p> : null}
          </div>
          <Button type="submit" disabled={sending}>
            {sending ? "Sending…" : "Send message"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Demo form — messages are validated but not delivered to an inbox yet.
          </p>
        </form>

        <aside className="card-surface h-fit space-y-4 p-6 text-sm">
          <div className="flex gap-3">
            <Mail className="size-4 text-primary" />
            <div>
              <p className="font-medium">Email</p>
              <p className="text-muted-foreground">support@laundryconnect.demo</p>
            </div>
          </div>
          <div className="flex gap-3">
            <Phone className="size-4 text-primary" />
            <div>
              <p className="font-medium">Phone</p>
              <p className="text-muted-foreground">+91 98765 43210</p>
            </div>
          </div>
          <div className="flex gap-3">
            <MapPin className="size-4 text-primary" />
            <div>
              <p className="font-medium">Office</p>
              <p className="text-muted-foreground">Koramangala, Bengaluru 560034</p>
            </div>
          </div>
        </aside>
      </div>
    </PublicShell>
  );
}
