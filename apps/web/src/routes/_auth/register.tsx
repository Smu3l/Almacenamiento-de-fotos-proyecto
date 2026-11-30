import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { FormField } from "../../components/auth/FormField";
import { GoogleSignInButton } from "../../components/auth/GoogleSignInButton";
import { authClient } from "../../lib/auth-client";
import { describeAuthError } from "../../lib/auth-errors";
import { sessionQueryOptions } from "../../lib/session";

export const Route = createFileRoute("/_auth/register")({
  component: RegisterPage,
});

function RegisterPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const signUp = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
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

    if (name.trim().length < 2) {
      setFormError("Escribe un nombre de al menos 2 caracteres.");
      return;
    }

    if (password.length < 8) {
      setFormError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    signUp.mutate();
  }

  return (
    <>
      <header className="auth-panel__header">
        <p className="eyebrow">Registro</p>
        <h2 className="auth-panel__title">Abrir tu cuarto oscuro</h2>
        <p className="auth-panel__subtitle">
          Tu espacio queda aislado: nadie más puede ver tus archivos.
        </p>
      </header>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <FormField
          id="register-name"
          label="Nombre"
          value={name}
          onChange={setName}
          autoComplete="name"
          placeholder="Lucía Ferrer"
          disabled={signUp.isPending}
        />
        <FormField
          id="register-email"
          label="Correo"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
          placeholder="fotografo@estudio.com"
          disabled={signUp.isPending}
        />
        <FormField
          id="register-password"
          label="Contraseña"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          placeholder="••••••••"
          hint="Mínimo 8 caracteres."
          minLength={8}
          disabled={signUp.isPending}
        />

        {formError ? (
          <p className="form-error" role="alert">
            {formError}
          </p>
        ) : null}

        <button
          type="submit"
          className="btn btn--primary btn--block"
          disabled={signUp.isPending}
        >
          {signUp.isPending ? "Creando espacio…" : "Crear cuenta"}
        </button>
      </form>

      <p className="auth-divider">o</p>

      <GoogleSignInButton onError={setFormError} disabled={signUp.isPending} />

      <p className="auth-switch">
        ¿Ya tienes una cuenta? <Link to="/login">Iniciar sesión</Link>
      </p>
    </>
  );
}
