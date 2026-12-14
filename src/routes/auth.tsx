import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { WashingMachine, Loader2 } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { dashboardPathFor, ROLE_LABELS, SIGNUP_ROLES, type AppRole } from "@/lib/roles";
import { cn } from "@/lib/utils";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(255),
  password: z.string().min(6, "Password must be at least 6 characters").max(72),
});

const registerSchema = loginSchema.extend({
  fullName: z.string().trim().min(2, "Name is too short").max(100),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{8,15}$/, "Enter a valid phone number"),
});

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { mode?: "login" | "register" } =>
    search["mode"] === "register" ? { mode: "register" } : {},
  head: () => ({
    meta: [
      { title: "Sign in or create an account | LaundryConnect" },
      {
        name: "description",
        content:
          "Log in or register on LaundryConnect as a customer, laundry vendor or delivery partner to manage your laundry orders.",
      },
      { property: "og:title", content: "Sign in to LaundryConnect" },
      { property: "og:description", content: "Access your LaundryConnect customer, vendor or delivery dashboard." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { mode } = Route.useSearch();
  const navigate = useNavigate();
  const { isAuthenticated, roles, loading } = useAuth();
  const [tab, setTab] = useState<"login" | "register">(mode ?? "login");

  useEffect(() => {
    if (!loading && isAuthenticated) {
      navigate({ to: dashboardPathFor(roles), replace: true });
    }
  }, [loading, isAuthenticated, roles, navigate]);

  return (
    <div className="bg-hero flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-8 flex items-center justify-center gap-2">
          <span className="bg-brand flex size-10 items-center justify-center rounded-xl">
            <WashingMachine className="size-5 text-primary-foreground" />
          </span>
          <span className="font-display text-xl font-semibold">LaundryConnect</span>
        </Link>

        <div className="card-surface p-6 sm:p-8">
          <Tabs value={tab} onValueChange={(v) => setTab(v as "login" | "register")}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Login</TabsTrigger>
              <TabsTrigger value="register">Register</TabsTrigger>
            </TabsList>
            <TabsContent value="login" className="pt-6">
              <LoginForm />
            </TabsContent>
            <TabsContent value="register" className="pt-6">
              <RegisterForm onDone={() => setTab("login")} />
            </TabsContent>
          </Tabs>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          By continuing you agree to LaundryConnect's demo terms of service.
        </p>
      </div>
    </div>
  );
}

function LoginForm() {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({ defaultValues: { email: "", password: "" } });

  const onSubmit = handleSubmit(async (raw) => {
  const parsed = loginSchema.safeParse(raw);

  if (!parsed.success) {
    toast.error(parsed.error.issues[0]?.message ?? "Invalid details");
    return;
  }

  setSubmitting(true);

  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    setSubmitting(false);
    toast.error(error.message);
    return;
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    setSubmitting(false);
    toast.error("Could not retrieve your account.");
    return;
  }

  const { data: roleRows, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userData.user.id);

  setSubmitting(false);

  if (roleError) {
    toast.error("Could not load your account role.");
    return;
  }

  const roles = (roleRows ?? []).map((row) => row.role);

  toast.success("Welcome back!");

  if (roles.includes("admin")) {
    navigate({ to: "/admin" });
  } else if (roles.includes("vendor")) {
    navigate({ to: "/vendor" });
  } else if (roles.includes("delivery")) {
    navigate({ to: "/delivery" });
  } else {
    navigate({ to: "/dashboard" });
  }
});

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Email" error={errors.email?.message}>
        <Input type="email" autoComplete="email" placeholder="you@example.com" {...register("email")} />
      </Field>
      <Field label="Password" error={errors.password?.message}>
        <Input type="password" autoComplete="current-password" placeholder="••••••••" {...register("password")} />
      </Field>
      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
        Login
      </Button>
    </form>
  );
}

function RegisterForm({ onDone }: { onDone: () => void }) {
  const [submitting, setSubmitting] = useState(false);
  const [role, setRole] = useState<AppRole>("customer");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterValues>({ defaultValues: { fullName: "", email: "", phone: "", password: "" } });

  const onSubmit = handleSubmit(async (raw) => {
    const parsed = registerSchema.safeParse(raw);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid details");
      return;
    }
    setSubmitting(true);
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { full_name: parsed.data.fullName, phone: parsed.data.phone, role },
      },
    });
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    if (data.session) {
      toast.success("Account created!");
      return;
    }
    toast.success("Account created. Check your email to confirm, then log in.");
    onDone();
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <Label className="mb-2 block text-sm">I am registering as</Label>
        <div className="grid grid-cols-3 gap-2">
          {SIGNUP_ROLES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              className={cn(
                "rounded-lg border px-2 py-2 text-xs font-medium transition-colors",
                role === r
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:bg-secondary",
              )}
            >
              {ROLE_LABELS[r]}
            </button>
          ))}
        </div>
      </div>
      <Field label="Full name" error={errors.fullName?.message}>
        <Input placeholder="Aarav Sharma" {...register("fullName")} />
      </Field>
      <Field label="Email" error={errors.email?.message}>
        <Input type="email" autoComplete="email" placeholder="you@example.com" {...register("email")} />
      </Field>
      <Field label="Phone" error={errors.phone?.message}>
        <Input placeholder="9876543210" {...register("phone")} />
      </Field>
      <Field label="Password" error={errors.password?.message}>
        <Input type="password" autoComplete="new-password" placeholder="At least 6 characters" {...register("password")} />
      </Field>
      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
        Create account
      </Button>
    </form>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm">{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
