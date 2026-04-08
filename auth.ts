import { betterAuth } from "better-auth";
import { mcp } from "better-auth/plugins";
import { genericOAuth } from "better-auth/plugins";
import Database from "better-sqlite3";

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  secret: process.env.BETTER_AUTH_SECRET!,
  database: new Database("./auth.db"),
  plugins: [
    mcp({ loginPage: "/login" }),
    genericOAuth({
      config: [
        {
          providerId: "soundcloud",
          clientId: process.env.SOUNDCLOUD_CLIENT_ID!,
          clientSecret: process.env.SOUNDCLOUD_CLIENT_SECRET!,
          authorizationUrl: "https://secure.soundcloud.com/authorize",
          tokenUrl: "https://secure.soundcloud.com/oauth/token",
          // SoundCloud implements OAuth 2.1 which requires PKCE
          pkce: true,
          scopes: [],
          getUserInfo: async (tokens) => {
            const res = await fetch("https://api.soundcloud.com/me", {
              headers: {
                // SoundCloud expects "OAuth" not "Bearer"
                Authorization: `OAuth ${tokens.accessToken}`,
                Accept: "application/json; charset=utf-8",
              },
            });
            if (!res.ok) return null;
            const u = await res.json();
            console.log(u);
            return {
              id: String(u.id),
              name: u.full_name || u.username,
              // SoundCloud doesn't guarantee email in all accounts; synthesize a fallback
              email: u.email ?? `${u.permalink}@soundcloud.user`,
              image: u.avatar_url,
              emailVerified: !!u.email,
            };
          },
        },
      ],
    }),
  ],
});
