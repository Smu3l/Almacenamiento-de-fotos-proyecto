import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { authClient } from "../../lib/auth-client";
import { describeAuthError } from "../../lib/auth-errors";
import { sessionQueryOptions, type SessionUser } from "../../lib/session";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardPage,
});

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** exponent;
  const decimals = exponent === 0 ? 0 : 1;

  return `${value.toFixed(decimals)} ${units[exponent]}`;
}

function initialsOf(user: SessionUser): string {
  const source = user.name.trim() || user.email;
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: session } = useQuery(sessionQueryOptions);

  const signOut = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.signOut();

      if (error) {
        throw new Error(describeAuthError(error.code, error.message));
      }
    },
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: sessionQueryOptions.queryKey });
      queryClient.setQueryData(sessionQueryOptions.queryKey, null);
      await navigate({ to: "/login", replace: true });
    },
  });

  if (!session) {
    return null;
  }

  const { user } = session;
  const storageRatio =
    user.storageQuotaBytes > 0
      ? Math.min(user.storageUsedBytes / user.storageQuotaBytes, 1)
      : 0;
  const memberSince = new Date(user.createdAt).toLocaleDateString("es", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="dashboard">
      <header className="dashboard__bar glass">
        <div className="dashboard__brand">
          <span className="dashboard__mark">AV</span>
          <div>
            <p className="dashboard__brand-name">AetherVault</p>
            <p className="dashboard__brand-sub">Archivo personal</p>
          </div>
        </div>

        <div className="dashboard__identity">
          <span className="dashboard__avatar" aria-hidden="true">
            {user.image ? (
              <img src={user.image} alt="" />
            ) : (
              initialsOf(user)
            )}
          </span>
          <span className="dashboard__identity-text">
            <strong>{user.name}</strong>
            <span className="dashboard__email">{user.email}</span>
          </span>
          <button
            type="button"
            className="btn btn--ghost btn--compact"
            onClick={() => signOut.mutate()}
            disabled={signOut.isPending}
          >
            {signOut.isPending ? "Saliendo…" : "Cerrar sesión"}
          </button>
        </div>
      </header>

      {signOut.isError ? (
        <p className="form-error" role="alert">
          {signOut.error.message}
        </p>
      ) : null}

      <section className="dashboard__hero">
        <p className="eyebrow">Fase 2 · Sesión verificada</p>
        <h1 className="display-title">Tu archivo está en línea.</h1>
        <p className="lede">
          Esta es la vista protegida base. El explorador de carpetas y la
          galería virtualizada se construyen en las siguientes fases.
        </p>
      </section>

      <section className="dashboard__grid">
        <article className="dashboard__card glass">
          <p className="dashboard__card-label">Almacenamiento</p>
          <p className="dashboard__card-value">
            {formatBytes(user.storageUsedBytes)}
            <span className="dashboard__card-unit">
              {" "}
              de {formatBytes(user.storageQuotaBytes)}
            </span>
          </p>
          <div className="meter" role="presentation">
            <span
              className="meter__fill"
              style={{ width: `${Math.max(storageRatio * 100, 2)}%` }}
            />
          </div>
          <p className="dashboard__card-meta">
            {(storageRatio * 100).toFixed(1)}% utilizado · espacio aislado
          </p>
        </article>

        <article className="dashboard__card glass">
          <p className="dashboard__card-label">Cuenta</p>
          <p className="dashboard__card-value dashboard__card-value--sm">
            {memberSince}
          </p>
          <p className="dashboard__card-meta">
            {user.emailVerified ? "Correo verificado" : "Correo sin verificar"}
          </p>
        </article>

        <article className="dashboard__card glass">
          <p className="dashboard__card-label">Sesión</p>
          <p className="dashboard__card-value dashboard__card-value--mono">
            {session.session.id.slice(0, 8)}…
          </p>
          <p className="dashboard__card-meta">
            Expira el{" "}
            {new Date(session.session.expiresAt).toLocaleDateString("es", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
          </p>
        </article>
      </section>

      <section className="dashboard__panel glass-elevated">
        <div className="dashboard__panel-heading">
          <div>
            <p className="eyebrow">Explorador base</p>
            <h2 className="dashboard__panel-title">Sin carpetas todavía</h2>
          </div>
          <span className="dashboard__badge">Fase 3</span>
        </div>
        <p className="dashboard__panel-copy">
          El motor de almacenamiento, la subida concurrente y las miniaturas
          WebP llegarán a este mismo espacio. Mientras tanto, tu sesión ya está
          protegida con cookies HttpOnly validadas en el backend.
        </p>
        <ul className="dashboard__checklist">
          <li>Registro e inicio de sesión con correo y contraseña</li>
          <li>Google OAuth 2.0 listo para configurar credenciales</li>
          <li>Endpoints privados protegidos por middleware de sesión</li>
        </ul>
      </section>
    </div>
  );
}
