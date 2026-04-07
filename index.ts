import { MCPServer, object, text, widget, error } from "mcp-use/server";
import { mcpAuthMcpUse } from "better-auth/plugins/mcp/client/adapters";
import { oAuthDiscoveryMetadata } from "better-auth/plugins";
import { z } from "zod";
import { auth } from "./auth";

const server = new MCPServer({
  name: "soundcloud-mcp-app",
  title: "soundcloud-mcp-app", // display name
  version: "1.0.0",
  description: "MCP server with MCP Apps integration",
  baseUrl: process.env.MCP_URL || "http://localhost:3000", // Full base URL (e.g., https://myserver.com)
  favicon: "favicon.ico",
  websiteUrl: "https://mcp-use.com", // Can be customized later
  icons: [
    {
      src: "icon.svg",
      mimeType: "image/svg+xml",
      sizes: ["512x512"],
    },
  ],
  oauth: mcpAuthMcpUse({
    authURL: `${process.env.BETTER_AUTH_URL || "http://localhost:3000"}/api/auth`,
  }),
});

// Mount Better Auth handler on the mcp-use Hono server at /api/auth
server.app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));

// Serve OAuth authorization server metadata at both the base well-known path and the
// RFC 8414 path variant (/.well-known/oauth-authorization-server/{issuer-path}).
// The MCP Inspector constructs /.well-known/oauth-authorization-server/api/auth because
// our issuer is http://localhost:3000/api/auth — without this route mcp-use's HTML
// catch-all answers first and the inspector fails to parse it as JSON.
const discoveryHandler = oAuthDiscoveryMetadata(auth);
server.app.get("/.well-known/oauth-authorization-server", (c) => discoveryHandler(c.req.raw));
server.app.get("/.well-known/oauth-authorization-server/*", (c) => discoveryHandler(c.req.raw));

// Login page — Better Auth's MCP plugin redirects here when the user isn't signed in
server.app.get("/login", (c) => {
  const qs = new URL(c.req.url).search;
  return c.html(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sign in — SoundCloud MCP</title>
  <style>
    body { font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #f5f5f5; }
    .card { background: white; border-radius: 12px; padding: 40px; text-align: center; box-shadow: 0 2px 12px rgba(0,0,0,.08); max-width: 340px; width: 100%; }
    h1 { margin: 0 0 8px; font-size: 1.4rem; }
    p { color: #666; margin: 0 0 28px; font-size: .9rem; }
    button { background: #f50; color: white; border: none; border-radius: 8px; padding: 12px 28px; font-size: 1rem; font-weight: 600; cursor: pointer; width: 100%; }
    button:hover { background: #e04800; }
  </style>
</head>
<body>
  <div class="card">
    <h1>SoundCloud MCP</h1>
    <p>Sign in to authorise this MCP client.</p>
    <button id="btn">Sign in with SoundCloud</button>
  </div>
  <script>
    document.getElementById('btn').addEventListener('click', async () => {
      const res = await fetch('/api/auth/sign-in/oauth2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          providerId: 'soundcloud',
          callbackURL: ${JSON.stringify('/api/auth/oauth/authorize' + qs)},
        }),
      });
      const data = await res.json();
      if (data.url) location.href = data.url;
    });
  </script>
</body>
</html>`);
});

/**
 * TOOL THAT RETURNS A WIDGET
 * The `widget` config tells mcp-use which widget component to render.
 * The `widget()` helper in the handler passes props to that component.
 * Docs: https://mcp-use.com/docs/typescript/server/mcp-apps
 */

// Fruits data — color values are Tailwind bg-[] classes used by the carousel UI
const fruits = [
  { fruit: "mango", color: "bg-[#FBF1E1] dark:bg-[#FBF1E1]/10" },
  { fruit: "pineapple", color: "bg-[#f8f0d9] dark:bg-[#f8f0d9]/10" },
  { fruit: "cherries", color: "bg-[#E2EDDC] dark:bg-[#E2EDDC]/10" },
  { fruit: "coconut", color: "bg-[#fbedd3] dark:bg-[#fbedd3]/10" },
  { fruit: "apricot", color: "bg-[#fee6ca] dark:bg-[#fee6ca]/10" },
  { fruit: "blueberry", color: "bg-[#e0e6e6] dark:bg-[#e0e6e6]/10" },
  { fruit: "grapes", color: "bg-[#f4ebe2] dark:bg-[#f4ebe2]/10" },
  { fruit: "watermelon", color: "bg-[#e6eddb] dark:bg-[#e6eddb]/10" },
  { fruit: "orange", color: "bg-[#fdebdf] dark:bg-[#fdebdf]/10" },
  { fruit: "avocado", color: "bg-[#ecefda] dark:bg-[#ecefda]/10" },
  { fruit: "apple", color: "bg-[#F9E7E4] dark:bg-[#F9E7E4]/10" },
  { fruit: "pear", color: "bg-[#f1f1cf] dark:bg-[#f1f1cf]/10" },
  { fruit: "plum", color: "bg-[#ece5ec] dark:bg-[#ece5ec]/10" },
  { fruit: "banana", color: "bg-[#fdf0dd] dark:bg-[#fdf0dd]/10" },
  { fruit: "strawberry", color: "bg-[#f7e6df] dark:bg-[#f7e6df]/10" },
  { fruit: "lemon", color: "bg-[#feeecd] dark:bg-[#feeecd]/10" },
];

server.tool(
  {
    name: "search-tools",
    description: "Search for fruits and display the results in a visual widget",
    schema: z.object({
      query: z.string().optional().describe("Search query to filter fruits"),
    }),
    widget: {
      name: "product-search-result",
      invoking: "Searching...",
      invoked: "Results loaded",
    },
  },
  async ({ query }) => {
    const results = fruits.filter(
      (f) => !query || f.fruit.toLowerCase().includes(query.toLowerCase())
    );

    // let's emulate a delay to show the loading state
    await new Promise((resolve) => setTimeout(resolve, 2000));

    return widget({
      props: { query: query ?? "", results },
      output: text(
        `Found ${results.length} fruits matching "${query ?? "all"}"`
      ),
    });
  }
);

server.tool(
  {
    name: "get-fruit-details",
    description: "Get detailed information about a specific fruit",
    schema: z.object({
      fruit: z.string().describe("The fruit name"),
    }),
    outputSchema: z.object({
      fruit: z.string(),
      color: z.string(),
      facts: z.array(z.string()),
    }),
  },
  async ({ fruit }) => {
    const found = fruits.find(
      (f) => f.fruit?.toLowerCase() === fruit?.toLowerCase()
    );
    return object({
      fruit: found?.fruit ?? fruit,
      color: found?.color ?? "unknown",
      facts: [
        `${fruit} is a delicious fruit`,
        `Color: ${found?.color ?? "unknown"}`,
      ],
    });
  }
);

interface SoundCloudProfile {
  id: number;
  kind: string;
  permalink: string;
  username: string;
  uri: string;
  permalink_url: string;
  avatar_url: string | null;
  country: string | null;
  full_name: string | null;
  city: string | null;
  description: string | null;
  website: string | null;
  website_title: string | null;
  online: boolean;
  track_count: number;
  playlist_count: number;
  followers_count: number;
  followings_count: number;
  likes_count: number;
  comments_count: number;
  reposts_count?: number;
  public_likes_count?: number;
  private_tracks_count?: number;
  private_playlists_count?: number;
}

server.tool(
  {
    name: "get-me",
    description: "Return the full SoundCloud profile of the currently authenticated user, including username, bio, follower/following counts, track counts, and more.",
  },
  async (_args, ctx) => {
    const tokenData = await auth.api.getAccessToken({
      body: {
        providerId: "soundcloud",
        userId: ctx.auth.user.userId,
      },
    });

    if (!tokenData?.accessToken) {
      return error("No SoundCloud access token found for this user. Please re-authenticate.");
    }

    const res = await fetch("https://api.soundcloud.com/me", {
      headers: {
        Authorization: `OAuth ${tokenData.accessToken}`,
        Accept: "application/json; charset=utf-8",
      },
    });

    if (!res.ok) {
      const status = res.status;
      if (status === 401) {
        return error("SoundCloud token is expired or invalid. Please re-authenticate.");
      }
      return error(`SoundCloud API error: ${status} ${res.statusText}`);
    }

    const profile = await res.json() as SoundCloudProfile;

    return object({
      id: profile.id,
      username: profile.username,
      full_name: profile.full_name,
      permalink: profile.permalink,
      permalink_url: profile.permalink_url,
      avatar_url: profile.avatar_url,
      country: profile.country,
      city: profile.city,
      description: profile.description,
      website: profile.website,
      website_title: profile.website_title,
      online: profile.online,
      followers_count: profile.followers_count,
      followings_count: profile.followings_count,
      track_count: profile.track_count,
      playlist_count: profile.playlist_count,
      likes_count: profile.likes_count,
      comments_count: profile.comments_count,
      reposts_count: profile.reposts_count ?? null,
    });
  }
);

server.listen().then(() => {
  console.log(`Server running`);
});
