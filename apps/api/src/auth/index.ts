import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "../db/client.js";
import * as schema from "../db/schema.js";
import { env } from "../env.js";

const googleConfigured =
  env.auth.googleClientId !== null && env.auth.googleClientSecret !== null;

if (!googleConfigured) {
  console.warn(
    "[auth] GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set. Google sign-in is disabled until they are configured.",
  );
}

export const auth = betterAuth({
  appName: "AetherVault",
  baseURL: env.auth.url,
  basePath: "/api/auth",
  secret: env.auth.secret,
  trustedOrigins: [...env.auth.trustedOrigins],

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
    },
  }),

  advanced: {
    database: {
      generateId: "uuid",
    },
    // Session cookies travel only as HttpOnly cookies, never as JS-readable values.
    defaultCookieAttributes: {
      httpOnly: true,
      secure: env.isProduction,
      sameSite: env.isProduction ? "none" : "lax",
      path: "/",
    },
  },

  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },

  user: {
    // Better Auth calls this field `image`; the AetherVault schema stores it as avatar_url.
    fields: {
      image: "avatarUrl",
    },
  },

  socialProviders:
    googleConfigured && env.auth.googleClientId && env.auth.googleClientSecret
      ? {
          google: {
            clientId: env.auth.googleClientId,
            clientSecret: env.auth.googleClientSecret,
          },
        }
      : {},
});

export type Auth = typeof auth;
export type AuthSession = typeof auth.$Infer.Session;
export type AuthUser = AuthSession["user"];
