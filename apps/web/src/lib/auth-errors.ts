const errorMessages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Correo o contraseña incorrectos.",
  INVALID_EMAIL: "El correo no tiene un formato válido.",
  USER_ALREADY_EXISTS:
    "Ya existe una cuenta con este correo. Inicia sesión en su lugar.",
  PASSWORD_TOO_SHORT: "La contraseña debe tener al menos 8 caracteres.",
  PASSWORD_TOO_LONG: "La contraseña es demasiado larga.",
  EMAIL_NOT_VERIFIED: "Debes verificar tu correo antes de continuar.",
  INVALID_NAME: "Escribe un nombre válido.",
};

export function describeAuthError(
  code: string | undefined,
  message: string | undefined,
): string {
  if (code && errorMessages[code]) {
    return errorMessages[code];
  }

  return message && message.length > 0
    ? message
    : "No se pudo completar la operación. Inténtalo de nuevo.";
}
