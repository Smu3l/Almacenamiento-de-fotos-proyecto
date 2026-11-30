import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { FormField } from "../../components/auth/FormField";
import { GoogleSignInButton } from "../../components/auth/GoogleSignInButton";
import { authClient } from "../../lib/auth-client";
import { describeAuthError } from "../../lib/auth-errors";
import { sessionQueryOptions } from "../../lib/session";

export const Route = createFileRoute("/_auth/login")({
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const signIn = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.signIn.email({
        email: email.trim(),
        password,
        rememberMe: true,
      });

      if (error) {
        throw new Error(describeAuthError(error.code, error.message));
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: sessionQueryOptions.queryKey,
      });
      await navigate({ to: "/dashboard" });
    },
    onError: (error: Error) => {
      setFormError(error.message);
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    signIn.mutate();
  }

  return (
    <>
      <header className="auth-panel__header">
        <p className="eyebrow">Acceso</p>
        <h2 className="auth-panel__title">Entrar al archivo</h2>
        <p className="auth-panel__subtitle">
          Usa el correo con el que registraste tu espacio privado.
        </p>
      </header>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <FormField
          id="login-email"
          label="Correo"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
          placeholder="fotografo@estudio.com"
          disabled={signIn.isPending}
        />
        <FormField
          id="login-password"
          label="Contraseña"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          placeholder="••••••••"
          disabled={signIn.isPending}
        />

        {formError ? (
          <p className="form-error" role="alert">
            {formError}
          </p>
        ) : null}

        <button
          type="submit"
          className="btn btn--primary btn--block"
          disabled={signIn.isPending}
        >
          {signIn.isPending ? "Verificando…" : "Iniciar sesión"}
        </button>
      </form>

      <p className="auth-divider">o</p>

      <GoogleSignInButton
        onError={setFormError}
        disabled={signIn.isPending}
      />

      <p className="auth-switch">
        ¿Todavía no tienes espacio?{" "}
        <Link to="/register">Crear una cuenta</Link>
      </p>
    </>
  );
}
