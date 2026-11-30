import { useState } from "react";
import { describeAuthError } from "../../lib/auth-errors";
import { authClient } from "../../lib/auth-client";

interface GoogleSignInButtonProps {
  onError: (message: string) => void;
  disabled?: boolean;
}

export function GoogleSignInButton({
  onError,
  disabled = false,
}: GoogleSignInButtonProps) {
  const [pending, setPending] = useState(false);

  async function handleClick() {
    setPending(true);

    try {
      const callbackURL = `${window.location.origin}/dashboard`;
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL,
        errorCallbackURL: `${window.location.origin}/login`,
      });

      if (error) {
        onError(describeAuthError(error.code, error.message));
        setPending(false);
      }
      // On success Better Auth redirects the browser to Google.
    } catch (cause) {
      onError(
        cause instanceof Error
          ? cause.message
          : "No se pudo iniciar sesión con Google.",
      );
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      className="btn btn--ghost btn--block"
      onClick={handleClick}
      disabled={disabled || pending}
    >
      <svg
        className="btn__glyph"
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <path
          fill="#EA4335"
          d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4-5.5 4-3.3 0-6-2.8-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.1 14.7 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.3-.2-2H12Z"
        />
      </svg>
      {pending ? "Conectando con Google…" : "Continuar con Google"}
    </button>
  );
}
