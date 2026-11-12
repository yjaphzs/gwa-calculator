"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Spinner } from "@/components/ui/spinner";
import { AuthFormHeader } from "@/features/auth/components/shared/auth-form-header";
import { FormRootError } from "@/features/auth/components/shared/form-root-error";
import { GoogleSignInButton } from "@/features/auth/components/shared/google-sign-in-button";
import { MAX_LENGTH } from "@/config/limits";
import { useRedirectParam } from "@/features/auth/hooks/use-redirect-param";
import { emailField } from "@/features/auth/lib/auth-schemas";
import { withRedirect } from "@/features/auth/lib/redirect";
import { signIn, signInWithGoogle } from "@/lib/firebase/auth";
import { getAuthErrorMessage } from "@/lib/firebase/errors";

// The password has no cap here, so an older, longer password still signs in.
const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Password is required."),
});
type LoginSchema = z.infer<typeof loginSchema>;

export function LoginForm() {
  const redirect = useRedirectParam();
  const [googleLoading, setGoogleLoading] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginSchema>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: LoginSchema) {
    try {
      await signIn(values.email, values.password);
      // Redirect handled by GuestGuard once auth state updates.
    } catch (err) {
      setError("root", { message: getAuthErrorMessage(err) });
    }
  }

  async function handleGoogle() {
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError("root", { message: getAuthErrorMessage(err) });
      setGoogleLoading(false);
    }
  }

  const busy = isSubmitting || googleLoading;

  return (
    <form className="flex flex-col gap-6" onSubmit={handleSubmit(onSubmit)}>
      <FieldGroup>
        <AuthFormHeader title="Welcome back">
          Sign in to sync your GWA across your devices
        </AuthFormHeader>

        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="login-email">Email</FieldLabel>
          <Input
            id="login-email"
            type="email"
            placeholder="email@example.com"
            aria-invalid={!!errors.email}
            autoComplete="email"
            maxLength={MAX_LENGTH.email}
            disabled={busy}
            {...register("email")}
          />
          <FieldError errors={[errors.email]} />
        </Field>

        <Field data-invalid={!!errors.password}>
          <div className="flex items-center">
            <FieldLabel htmlFor="login-password">Password</FieldLabel>
            <Link href="/forgot-password" className="ml-auto text-sm underline-offset-4 hover:underline">
              Forgot your password?
            </Link>
          </div>
          <PasswordInput
            id="login-password"
            aria-invalid={!!errors.password}
            autoComplete="current-password"
            disabled={busy}
            {...register("password")}
          />
          <FieldError errors={[errors.password]} />
        </Field>

        <FormRootError message={errors.root?.message} />

        <Field>
          <Button type="submit" disabled={busy}>
            {isSubmitting && <Spinner data-icon="inline-start" />}
            {isSubmitting ? "Signing in…" : "Login"}
          </Button>
        </Field>

        <FieldSeparator>or</FieldSeparator>

        <GoogleSignInButton loading={googleLoading} disabled={busy} onClick={handleGoogle} />

        <p className="text-center text-sm text-muted-foreground">
          Don&apos;t have an account?{" "}
          <Link href={withRedirect("/register", redirect)} className="underline underline-offset-4 hover:text-primary">
            Create one
          </Link>
        </p>
      </FieldGroup>
    </form>
  );
}
