import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { sessionQueryOptions } from "../lib/session";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.ensureQueryData(
      sessionQueryOptions,
    );

    if (!session) {
      throw redirect({ to: "/login" });
    }

    return { session };
  },
  component: () => <Outlet />,
});
