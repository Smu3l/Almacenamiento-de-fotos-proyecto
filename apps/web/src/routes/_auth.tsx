import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
} from "@tanstack/react-router";
import { sessionQueryOptions } from "../lib/session";

export const Route = createFileRoute("/_auth")({
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.ensureQueryData(
      sessionQueryOptions,
    );

    if (session) {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: AuthLayout,
});

function AuthLayout() {
  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <p className="eyebrow">{import.meta.env.VITE_APP_NAME || "Velum"} · Archivo privado</p>
        <h1 className="display-title">
          Cada negativo,
          <br />
          en su lugar exacto.
        </h1>
        <p className="lede">
          Un cuarto oscuro digital para tus fotos, videos, documentos y
          respaldos. Explora carpetas de más de 20.000 archivos sin perder el
          ritmo de la luz.
        </p>
        <ul className="auth-facts">
          <li>
            <span className="auth-facts__index">01</span>
            Galería virtualizada a 60 FPS constantes.
          </li>
          <li>
            <span className="auth-facts__index">02</span>
            Miniaturas WebP y metadatos EXIF generados al subir.
          </li>
          <li>
            <span className="auth-facts__index">03</span>
            Espacio aislado por usuario y sesiones con cookies HttpOnly.
          </li>
        </ul>
        <p className="auth-aside__foot">
          <Link to="/">Volver a la portada</Link>
        </p>
      </aside>

      <section className="auth-panel glass-elevated">
        <Outlet />
      </section>
    </div>
  );
}
