import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: LandingPage,
});

function LandingPage() {
  return (
    <section className="stage">
      <p className="eyebrow">AetherVault</p>
      <h1 className="display-title">Tu archivo personal, sin límites visuales.</h1>
      <p className="lede">
        Base de infraestructura lista. La galería virtualizada llega en la Fase 4.
      </p>
    </section>
  );
}
