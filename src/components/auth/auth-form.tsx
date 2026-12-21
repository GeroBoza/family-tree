"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { authClient, useSession } from "@/lib/auth/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const loginSchema = z.object({
  email: z.email("Email inválido"),
  password: z.string().min(8, "Mínimo 8 caracteres"),
});

const registerSchema = loginSchema.extend({
  name: z.string().min(2, "Indicá tu nombre"),
});

const recoverSchema = z.object({
  email: z.email("Email inválido"),
});

const resetSchema = z
  .object({
    password: z.string().min(8, "Mínimo 8 caracteres"),
    confirm: z.string().min(8),
  })
  .refine((v) => v.password === v.confirm, {
    message: "Las contraseñas no coinciden",
    path: ["confirm"],
  });

function nextPath(search: ReturnType<typeof useSearchParams>) {
  const next = search.get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/dashboard";
  return next;
}

function useRedirectIfAuthenticated(next: string) {
  const router = useRouter();
  const { data, isPending } = useSession();

  useEffect(() => {
    if (!isPending && data?.user) {
      router.replace(next);
    }
  }, [data?.user, isPending, next, router]);

  return isPending || Boolean(data?.user);
}

/**
 * Full page load so every session consumer starts from the cookie the API just set,
 * instead of racing in-flight `get-session` requests from the previous page.
 */
async function enterApp(next: string): Promise<string | null> {
  const { data } = await authClient.getSession();
  if (!data?.user) {
    return "Se inició sesión, pero el navegador no guardó la sesión. Revisá que no esté bloqueando cookies.";
  }
  window.location.replace(next);
  return null;
}

export function LoginForm() {
  const search = useSearchParams();
  const next = nextPath(search);
  const checkingSession = useRedirectIfAuthenticated(next);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: z.infer<typeof loginSchema>) {
    setError(null);
    const { error: err } = await authClient.signIn.email({
      email: values.email,
      password: values.password,
    });
    if (err) {
      setError(err.message || "No se pudo iniciar sesión.");
      return;
    }
    const sessionError = await enterApp(next);
    if (sessionError) setError(sessionError);
  }

  if (checkingSession) {
    return <p className="text-center text-sm text-neutral-600">Cargando sesión…</p>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Iniciar sesión</CardTitle>
        <CardDescription>Entrá para ver y editar tus árboles.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" {...form.register("email")} />
            {form.formState.errors.email ? (
              <p className="text-sm text-red-700">{form.formState.errors.email.message}</p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Contraseña</Label>
            <Input id="password" type="password" autoComplete="current-password" {...form.register("password")} />
            {form.formState.errors.password ? (
              <p className="text-sm text-red-700">{form.formState.errors.password.message}</p>
            ) : null}
          </div>
          {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
          <Button className="w-full" type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Entrando…" : "Entrar"}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-neutral-600">
          <Link className="underline" href={`/recuperar?next=${encodeURIComponent(nextPath(search))}`}>
            ¿Olvidaste tu contraseña?
          </Link>
        </p>
        <p className="mt-2 text-center text-sm text-neutral-600">
          ¿No tenés cuenta?{" "}
          <Link className="underline" href={`/registro?next=${encodeURIComponent(nextPath(search))}`}>
            Registrate
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export function RegisterForm() {
  const search = useSearchParams();
  const next = nextPath(search);
  const checkingSession = useRedirectIfAuthenticated(next);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  async function onSubmit(values: z.infer<typeof registerSchema>) {
    setError(null);
    const { error: err } = await authClient.signUp.email({
      name: values.name,
      email: values.email,
      password: values.password,
    });
    if (err) {
      setError(err.message || "No se pudo crear la cuenta.");
      return;
    }
    const sessionError = await enterApp(next);
    if (sessionError) setError(sessionError);
  }

  if (checkingSession) {
    return <p className="text-center text-sm text-neutral-600">Cargando sesión…</p>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Crear cuenta</CardTitle>
        <CardDescription>Empezá a armar el árbol de tu familia.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          <div className="space-y-2">
            <Label htmlFor="name">Nombre</Label>
            <Input id="name" autoComplete="name" {...form.register("name")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" {...form.register("email")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Contraseña</Label>
            <Input id="password" type="password" autoComplete="new-password" {...form.register("password")} />
          </div>
          {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
          <Button className="w-full" type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Creando…" : "Crear cuenta"}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-neutral-600">
          ¿Ya tenés cuenta?{" "}
          <Link className="underline" href={`/login?next=${encodeURIComponent(nextPath(search))}`}>
            Iniciá sesión
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export function RecoverForm() {
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof recoverSchema>>({
    resolver: zodResolver(recoverSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: z.infer<typeof recoverSchema>) {
    setError(null);
    await authClient.requestPasswordReset({
      email: values.email,
      redirectTo: `${window.location.origin}/restablecer`,
    });
    // Mensaje genérico: no revelar si el email existe
    setDone(true);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recuperar contraseña</CardTitle>
        <CardDescription>
          Si el email está registrado, vas a recibir un enlace para restablecerla.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {done ? (
          <p className="text-sm text-neutral-700">
            Si hay una cuenta con ese email, enviamos instrucciones. Revisá tu correo.
          </p>
        ) : (
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" {...form.register("email")} />
            </div>
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
            <Button className="w-full" type="submit">
              Enviar enlace
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export function ResetForm() {
  const search = useSearchParams();
  const router = useRouter();
  const token = search.get("token");
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: "", confirm: "" },
  });

  if (!token || search.get("error")) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Enlace inválido</CardTitle>
          <CardDescription>Pedí un nuevo enlace de recuperación.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <Link href="/recuperar">Volver a recuperar</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  async function onSubmit(values: z.infer<typeof resetSchema>) {
    setError(null);
    const { error: err } = await authClient.resetPassword({
      newPassword: values.password,
      token: token!,
    });
    if (err) {
      setError(err.message || "No se pudo restablecer.");
      return;
    }
    router.push("/login");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Nueva contraseña</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          <div className="space-y-2">
            <Label htmlFor="password">Contraseña</Label>
            <Input id="password" type="password" {...form.register("password")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm">Confirmar</Label>
            <Input id="confirm" type="password" {...form.register("confirm")} />
          </div>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <Button className="w-full" type="submit">
            Guardar
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
