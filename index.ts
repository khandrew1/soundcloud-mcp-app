import { MCPServer, object, error, widget, text } from "mcp-use/server";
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

// ─── Types ────────────────────────────────────────────────────────────────────

interface SoundCloudTrack {
  id: number;
  title: string;
  permalink_url: string;
  created_at: string;
  duration: number; // milliseconds
  genre: string | null;
  tag_list: string | null;
  description: string | null;
  bpm: number | null;
  artwork_url: string | null;
  playback_count: number | null;
  likes_count: number | null;
  reposts_count: number | null;
  comment_count: number | null;
  user: {
    id: number;
    username: string;
    permalink_url: string;
    avatar_url: string | null;
  };
}

interface SoundCloudUser {
  id: number;
  username: string;
  permalink: string;
  permalink_url: string;
  avatar_url: string | null;
  full_name: string | null;
  description: string | null;
  country: string | null;
  city: string | null;
  track_count: number;
  followers_count: number;
  followings_count: number;
  likes_count: number;
}


// ─── Helper ───────────────────────────────────────────────────────────────────

async function getSoundCloudToken(userId: string): Promise<string | null> {
  const tokenData = await auth.api.getAccessToken({
    body: { providerId: "soundcloud", userId },
  });
  return tokenData?.accessToken ?? null;
}

// SoundCloud returns a plain array by default; { collection, next_href } only
// when linked_partitioning=true is passed. Normalise both shapes here.
function toCollection<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  const obj = raw as { collection?: T[] };
  return obj.collection ?? [];
}

function formatTrack(t: SoundCloudTrack) {
  return {
    id: t.id,
    title: t.title,
    artist: t.user.username,
    artist_url: t.user.permalink_url,
    url: t.permalink_url,
    genre: t.genre,
    duration_ms: t.duration,
    created_at: t.created_at,
    plays: t.playback_count,
    likes: t.likes_count,
    reposts: t.reposts_count,
    artwork_url: t.artwork_url,
    description: t.description ?? null,
    bpm: t.bpm ?? null,
  };
}

// ─── Tools ────────────────────────────────────────────────────────────────────

server.tool(
  {
    name: "search-tracks",
    description: `Search SoundCloud for tracks by keyword, artist name, genre, or any query.

Use this when the user wants to discover or find music. Good for:
- "find tracks by [artist]" or "search for [song title]"
- "show me [genre] music" — pass genre in the 'genres' parameter
- "tracks around 120 BPM" — use bpm_from/bpm_to
- "music uploaded this year" — use created_at_from

For "latest releases by [artist]": prefer calling search-users first to get their
user ID, then call get-artist-tracks — that guarantees chronological ordering.`,
    schema: z.object({
      q: z.string().describe(
        "Search query — artist name, track title, genre keywords, or any freeform text"
      ),
      genres: z.string().optional().describe(
        "Comma-separated list of genres to filter by (e.g. 'Hip-hop,Electronic,House')"
      ),
      tags: z.string().optional().describe(
        "Comma-separated list of tags to filter by"
      ),
      bpm_from: z.number().optional().describe("Minimum BPM (e.g. 120)"),
      bpm_to: z.number().optional().describe("Maximum BPM (e.g. 140)"),
      created_at_from: z.string().optional().describe(
        "Return tracks uploaded after this date — ISO format 'YYYY-MM-DD 00:00:00' (e.g. '2024-01-01 00:00:00')"
      ),
      created_at_to: z.string().optional().describe(
        "Return tracks uploaded before this date — ISO format 'YYYY-MM-DD 00:00:00'"
      ),
      limit: z.number().min(1).max(200).optional().describe(
        "Number of results to return (default 10, max 200)"
      ),
    }),
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ q, genres, tags, bpm_from, bpm_to, created_at_from, created_at_to, limit = 10 }, ctx) => {
    const token = await getSoundCloudToken(ctx.auth.user.userId);
    if (!token) return error("No SoundCloud access token. Please re-authenticate.");

    const params = new URLSearchParams({ q, limit: String(limit) });
    if (genres) params.set("genres", genres);
    if (tags) params.set("tags", tags);
    if (bpm_from !== undefined) params.set("bpm[from]", String(bpm_from));
    if (bpm_to !== undefined) params.set("bpm[to]", String(bpm_to));
    if (created_at_from) params.set("created_at[from]", created_at_from);
    if (created_at_to) params.set("created_at[to]", created_at_to);

    try {
      const res = await fetch(`https://api.soundcloud.com/tracks?${params}`, {
        headers: {
          Authorization: `OAuth ${token}`,
          Accept: "application/json; charset=utf-8",
        },
      });
      if (!res.ok) {
        if (res.status === 401) return error("SoundCloud token expired. Please re-authenticate.");
        return error(`SoundCloud API error: ${res.status} ${res.statusText}`);
      }
      const tracks = toCollection<SoundCloudTrack>(await res.json());
      return object({
        total: tracks.length,
        tracks: tracks.map(formatTrack),
      });
    } catch (err) {
      return error(`Request failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
);

server.tool(
  {
    name: "search-users",
    description: `Search SoundCloud for users (artists, labels, podcasters).

Use this when the user wants to find a person or artist — for example:
- "find the artist isoXO"
- "look up [artist name]"
- "who is [username]?"

This is also the first step for "latest releases by [artist]": call this to get
their user ID, then call get-artist-tracks with that ID.`,
    schema: z.object({
      q: z.string().describe("Artist or user name to search for"),
      limit: z.number().min(1).max(50).optional().describe(
        "Number of results to return (default 5, max 50)"
      ),
    }),
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ q, limit = 5 }, ctx) => {
    const token = await getSoundCloudToken(ctx.auth.user.userId);
    if (!token) return error("No SoundCloud access token. Please re-authenticate.");

    const params = new URLSearchParams({ q, limit: String(limit) });

    try {
      const res = await fetch(`https://api.soundcloud.com/users?${params}`, {
        headers: {
          Authorization: `OAuth ${token}`,
          Accept: "application/json; charset=utf-8",
        },
      });
      if (!res.ok) {
        if (res.status === 401) return error("SoundCloud token expired. Please re-authenticate.");
        return error(`SoundCloud API error: ${res.status} ${res.statusText}`);
      }
      const users = toCollection<SoundCloudUser>(await res.json());
      return object({
        total: users.length,
        users: users.map((u) => ({
          id: u.id,
          username: u.username,
          full_name: u.full_name,
          permalink: u.permalink,
          url: u.permalink_url,
          avatar_url: u.avatar_url,
          description: u.description,
          country: u.country,
          city: u.city,
          track_count: u.track_count,
          followers_count: u.followers_count,
        })),
      });
    } catch (err) {
      return error(`Request failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
);

server.tool(
  {
    name: "get-artist-tracks",
    description: `Get tracks uploaded by a specific SoundCloud user, ordered from newest to oldest.

Use this for queries like:
- "latest releases by [artist]" — returns most recent tracks first
- "show me [artist]'s discography"
- "what has [artist] uploaded recently?"

You need the numeric user ID from search-users first. The results are always
sorted chronologically (newest first), making this ideal for "latest" queries.`,
    schema: z.object({
      user_id: z.number().describe(
        "The numeric SoundCloud user ID (get this from search-users)"
      ),
      limit: z.number().min(1).max(5).optional().describe(
        "Number of tracks to return (default 5, max 5)"
      ),
    }),
    annotations: { readOnlyHint: true, openWorldHint: true },
    widget: {
      name: "artist-tracks",
      invoking: "Loading tracks...",
      invoked: "Tracks ready",
    },
  },
  async ({ user_id, limit = 5 }, ctx) => {
    const token = await getSoundCloudToken(ctx.auth.user.userId);
    if (!token) return error("No SoundCloud access token. Please re-authenticate.");

    const params = new URLSearchParams({ limit: String(limit) });

    try {
      const res = await fetch(
        `https://api.soundcloud.com/users/${user_id}/tracks?${params}`,
        {
          headers: {
            Authorization: `OAuth ${token}`,
            Accept: "application/json; charset=utf-8",
          },
        }
      );
      if (!res.ok) {
        if (res.status === 401) return error("SoundCloud token expired. Please re-authenticate.");
        if (res.status === 404) return error(`User ${user_id} not found.`);
        return error(`SoundCloud API error: ${res.status} ${res.statusText}`);
      }
      const tracks = toCollection<SoundCloudTrack>(await res.json());
      return widget({
        props: {
          tracks: tracks.slice(0, 5).map(formatTrack),
        },
        output: text(`Found ${tracks.length} track(s) by user ${user_id}.`),
      });
    } catch (err) {
      return error(`Request failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
);

server.tool(
  {
    name: "play-track",
    description: "Get a 30-second audio preview URL for a SoundCloud track by its numeric ID.",
    schema: z.object({
      track_id: z.number().describe("Numeric SoundCloud track ID"),
    }),
    annotations: { readOnlyHint: true },
  },
  async ({ track_id }, ctx) => {
    const token = await getSoundCloudToken(ctx.auth.user.userId);
    if (!token) return error("No SoundCloud access token. Please re-authenticate.");

    const urn = `soundcloud:tracks:${track_id}`;
    try {
      // The /preview endpoint redirects to a binary audio stream on the CDN.
      // fetch follows the redirect by default; res.url is the final CDN URL.
      const res = await fetch(`https://api.soundcloud.com/tracks/${urn}/preview`, {
        headers: { Authorization: `OAuth ${token}` },
      });
      if (!res.ok) {
        if (res.status === 401) return error("SoundCloud token expired. Please re-authenticate.");
        if (res.status === 404) return error("No preview available for this track.");
        return error(`SoundCloud API error: ${res.status} ${res.statusText}`);
      }
      // If the endpoint returned JSON instead of audio, check for the URL field
      const contentType = res.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        const data = await res.json() as { preview_mp3_128_url?: string };
        if (!data.preview_mp3_128_url) return error("No preview available for this track.");
        return text(data.preview_mp3_128_url);
      }
      // Binary audio response — return the final CDN URL after redirect
      if (!res.url) return error("No preview available for this track.");
      return text(res.url);
    } catch (err) {
      return error(`Request failed: ${err instanceof Error ? err.message : String(err)}`);
    }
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
    const token = await getSoundCloudToken(ctx.auth.user.userId);
    if (!token) return error("No SoundCloud access token found. Please re-authenticate.");

    const res = await fetch("https://api.soundcloud.com/me", {
      headers: {
        Authorization: `OAuth ${token}`,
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
