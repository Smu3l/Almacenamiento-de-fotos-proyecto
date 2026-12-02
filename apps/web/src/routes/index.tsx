import { Link, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: LandingPage,
});

function LandingPage() {
  return (
    <section className="stage">
      <p className="eyebrow">{import.meta.env.VITE_APP_NAME || "Velum"}</p>
      <h1 className="display-title">Tu archivo personal, sin límites visuales.</h1>
      <p className="lede">
        Base de infraestructura lista. Entra a tu cuarto oscuro para ver el
        espacio protegido; la galería virtualizada llega en la Fase 4.
      </p>
      <div className="stage__actions">
        <Link to="/login" className="btn btn--primary">
          Iniciar sesión
        </Link>
        <Link to="/register" className="btn btn--ghost">
          Crear cuenta
        </Link>
      </div>
    </section>
  );
}
