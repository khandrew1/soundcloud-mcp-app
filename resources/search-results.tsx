import { useState, useRef, useEffect } from "react";
import {
  McpUseProvider,
  useWidget,
  useCallTool,
  Image,
  type WidgetMetadata,
} from "mcp-use/react";
import { ShimmerText } from "@openai/apps-sdk-ui/components/ShimmerText";
import { z } from "zod";

// ─── Schema ──────────────────────────────────────────────────────────────────

const trackItemSchema = z.object({
  kind: z.literal("track"),
  id: z.number(),
  title: z.string(),
  creator: z.string(),
  creator_url: z.string(),
  url: z.string(),
  artwork_url: z.string().nullable(),
  plays: z.number().nullable(),
  likes: z.number().nullable(),
});

const playlistItemSchema = z.object({
  kind: z.literal("playlist"),
  id: z.number(),
  title: z.string(),
  creator: z.string(),
  creator_url: z.string(),
  url: z.string(),
  artwork_url: z.string().nullable(),
  track_count: z.number(),
  likes: z.number().nullable(),
});

const propsSchema = z.object({
  items: z.array(z.discriminatedUnion("kind", [trackItemSchema, playlistItemSchema])),
});

export const widgetMetadata: WidgetMetadata = {
  description: "SoundCloud search results — tracks and playlists with preview playback",
  props: propsSchema,
  exposeAsTool: false,
};

type Props = z.infer<typeof propsSchema>;
type TrackItem = z.infer<typeof trackItemSchema>;
type PlaylistItem = z.infer<typeof playlistItemSchema>;

// ─── Design tokens ────────────────────────────────────────────────────────────

const ORANGE = "#ff5500";
const BG = "#111111";
const BORDER = "#1e1e1e";
const SURFACE = "#171717";
const TEXT_PRIMARY = "#f5f5f5";
const TEXT_SECONDARY = "#777777";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatCount(n: number | null): string {
  if (n === null || n === 0) return "";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function MusicNotePlaceholder() {
  return (
    <div
      style={{
        width: 48,
        height: 48,
        borderRadius: 4,
        background: "linear-gradient(135deg, #ff5500 0%, #cc3a00 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="rgba(255,255,255,0.85)">
        <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
      </svg>
    </div>
  );
}

function PlaylistPlaceholder() {
  return (
    <div
      style={{
        width: 48,
        height: 48,
        borderRadius: 4,
        background: "linear-gradient(135deg, #222 0%, #333 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="rgba(255,255,255,0.45)">
        <path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z" />
      </svg>
    </div>
  );
}

function SkeletonRow({ isLast }: { isLast: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: "16px",
        borderBottom: isLast ? "none" : `1px solid ${BORDER}`,
      }}
    >
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <div className="skeleton-box" style={{ width: 48, height: 48, borderRadius: 4, flexShrink: 0 }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ width: "40%" }}>
            <ShimmerText as="div" className="">&nbsp;</ShimmerText>
          </div>
          <div style={{ width: "25%" }}>
            <ShimmerText as="div" className="">&nbsp;</ShimmerText>
          </div>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div className="skeleton-box" style={{ width: 80, height: 32, borderRadius: 99 }} />
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <div className="skeleton-box" style={{ width: 24, height: 24, borderRadius: "50%" }} />
          <div className="skeleton-box" style={{ width: 32, height: 32, borderRadius: "50%" }} />
        </div>
      </div>
    </div>
  );
}

// ─── Track Row ────────────────────────────────────────────────────────────────

interface TrackRowProps {
  track: TrackItem;
  isLast: boolean;
  isSaved: boolean;
  isLoadingPreview: boolean;
  isPlaying: boolean;
  onPreview: (id: number) => void;
  onSave: (id: number) => void;
}

function TrackRow({ track, isLast, isSaved, isLoadingPreview, isPlaying, onPreview, onSave }: TrackRowProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: "16px",
        borderBottom: isLast ? "none" : `1px solid ${BORDER}`,
        backgroundColor: hovered ? SURFACE : "transparent",
        transition: "background-color 0.2s ease",
        cursor: "default",
      }}
    >
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        {track.artwork_url ? (
          <Image
            src={track.artwork_url}
            alt={track.title}
            style={{
              width: 48,
              height: 48,
              borderRadius: 4,
              objectFit: "cover",
              flexShrink: 0,
              display: "block",
              boxShadow: "0 4px 12px rgba(0,0,0,0.5)",
            }}
          />
        ) : (
          <MusicNotePlaceholder />
        )}

        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <div
            style={{
              fontSize: 15,
              fontWeight: 600,
              color: isPlaying ? ORANGE : TEXT_PRIMARY,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              lineHeight: 1.2,
              transition: "color 0.2s",
            }}
          >
            {track.title}
          </div>
          <div
            style={{
              fontSize: 13,
              color: TEXT_SECONDARY,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              lineHeight: 1.2,
            }}
          >
            {track.creator}
            {track.plays ? (
              <span style={{ marginLeft: 4, opacity: 0.8 }}>• {formatCount(track.plays)} plays</span>
            ) : null}
          </div>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <button
          onClick={() => onPreview(track.id)}
          disabled={isLoadingPreview}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 14px",
            borderRadius: 999,
            border: `1px solid ${isPlaying ? ORANGE : TEXT_SECONDARY}`,
            backgroundColor: "transparent",
            color: isPlaying ? ORANGE : TEXT_PRIMARY,
            fontSize: 12,
            fontWeight: 600,
            cursor: isLoadingPreview ? "wait" : "pointer",
            transition: "all 0.2s",
            opacity: isLoadingPreview ? 0.7 : 1,
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            {isPlaying ? (
              <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
            ) : (
              <path d="M8 5v14l11-7z" />
            )}
          </svg>
          {isPlaying ? "Stop" : "Preview"}
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <button
            onClick={() => onSave(track.id)}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: isSaved ? ORANGE : TEXT_SECONDARY,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transition: "transform 0.1s, color 0.2s",
              transform: hovered ? "scale(1.05)" : "scale(1)",
            }}
            aria-label={isSaved ? "Remove from library" : "Save to library"}
          >
            {isSaved ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            )}
          </button>

          <button
            onClick={() => window.open(track.url, "_blank")}
            style={{
              width: 36,
              height: 36,
              borderRadius: "50%",
              backgroundColor: TEXT_PRIMARY,
              color: BG,
              border: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              transition: "transform 0.1s, background-color 0.2s",
              transform: hovered ? "scale(1.05)" : "scale(1)",
            }}
            aria-label="Play on SoundCloud"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: 2 }}>
              <path d="M8 5v14l11-7z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Playlist Row ─────────────────────────────────────────────────────────────

interface PlaylistRowProps {
  playlist: PlaylistItem;
  isLast: boolean;
  isSaved: boolean;
  onSave: (id: number) => void;
}

function PlaylistRow({ playlist, isLast, isSaved, onSave }: PlaylistRowProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: "16px",
        borderBottom: isLast ? "none" : `1px solid ${BORDER}`,
        backgroundColor: hovered ? SURFACE : "transparent",
        transition: "background-color 0.2s ease",
        cursor: "default",
      }}
    >
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <div style={{ position: "relative", flexShrink: 0 }}>
          {playlist.artwork_url ? (
            <Image
              src={playlist.artwork_url}
              alt={playlist.title}
              style={{
                width: 48,
                height: 48,
                borderRadius: 4,
                objectFit: "cover",
                display: "block",
                boxShadow: "0 4px 12px rgba(0,0,0,0.5)",
              }}
            />
          ) : (
            <PlaylistPlaceholder />
          )}
          {/* playlist badge overlay */}
          <div
            style={{
              position: "absolute",
              bottom: -3,
              right: -3,
              width: 16,
              height: 16,
              borderRadius: 3,
              backgroundColor: BG,
              border: `1px solid ${BORDER}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="9" height="9" viewBox="0 0 24 24" fill={TEXT_SECONDARY}>
              <path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z" />
            </svg>
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <div
            style={{
              fontSize: 15,
              fontWeight: 600,
              color: TEXT_PRIMARY,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              lineHeight: 1.2,
            }}
          >
            {playlist.title}
          </div>
          <div
            style={{
              fontSize: 13,
              color: TEXT_SECONDARY,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              lineHeight: 1.2,
            }}
          >
            {playlist.creator} · {playlist.track_count} tracks
          </div>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            padding: "5px 11px",
            borderRadius: 999,
            border: `1px solid ${BORDER}`,
            color: TEXT_SECONDARY,
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.07em",
            textTransform: "uppercase",
          }}
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
            <path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z" />
          </svg>
          Playlist
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <button
            onClick={() => onSave(playlist.id)}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: isSaved ? ORANGE : TEXT_SECONDARY,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transition: "transform 0.1s, color 0.2s",
              transform: hovered ? "scale(1.05)" : "scale(1)",
            }}
            aria-label={isSaved ? "Remove from library" : "Save to library"}
          >
            {isSaved ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            )}
          </button>

          <button
            onClick={() => window.open(playlist.url, "_blank")}
            style={{
              width: 36,
              height: 36,
              borderRadius: "50%",
              backgroundColor: TEXT_PRIMARY,
              color: BG,
              border: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              transition: "transform 0.1s, background-color 0.2s",
              transform: hovered ? "scale(1.05)" : "scale(1)",
            }}
            aria-label="Open playlist on SoundCloud"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main widget ──────────────────────────────────────────────────────────────

export default function SearchResultsWidget() {
  const { props, isPending } = useWidget<Props>();
  const { callToolAsync } = useCallTool("play-track");

  const previewUrlCache = useRef<Record<number, string>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [playingId, setPlayingId] = useState<number | null>(null);
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    setPlayingId(null);
  };

  const playUrl = (trackId: number, url: string) => {
    stopAudio();
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingId(trackId);
    audio.play().catch(() => setPlayingId(null));
    audio.onended = () => setPlayingId(null);
  };

  const handlePreview = async (trackId: number) => {
    if (playingId === trackId) {
      stopAudio();
      return;
    }
    const cached = previewUrlCache.current[trackId];
    if (cached) {
      playUrl(trackId, cached);
      return;
    }
    setLoadingId(trackId);
    try {
      const result = await callToolAsync({ track_id: trackId });
      const url = result?.result || result?.content?.[0]?.text;
      if (url && !url.startsWith("Error")) {
        previewUrlCache.current[trackId] = url;
        playUrl(trackId, url);
      }
    } catch {
      // silently fail
    } finally {
      setLoadingId(null);
    }
  };

  const handleSave = (id: number) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const skeletonCount = 4;

  return (
    <McpUseProvider autoSize>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body, div, span, p { font-family: 'Figtree', -apple-system, BlinkMacSystemFont, sans-serif; }

        @keyframes skeleton-pulse {
          0%, 100% { opacity: 0.3; }
          50% { opacity: 0.55; }
        }
        .skeleton-box {
          background-color: #282828;
          animation: skeleton-pulse 1.6s ease-in-out infinite;
          height: 12px;
          border-radius: 4px;
        }
      `}</style>

      <div
        className="dark"
        style={{
          backgroundColor: BG,
          borderRadius: 14,
          border: `1px solid ${BORDER}`,
          overflow: "hidden",
          fontFamily: "'Figtree', -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        {isPending
          ? Array.from({ length: skeletonCount }, (_, i) => (
              <SkeletonRow key={i} isLast={i === skeletonCount - 1} />
            ))
          : props.items.map((item, index) => {
              const isLast = index === props.items.length - 1;
              if (item.kind === "track") {
                return (
                  <TrackRow
                    key={`track-${item.id}`}
                    track={item}
                    isLast={isLast}
                    isSaved={savedIds.has(item.id)}
                    isLoadingPreview={loadingId === item.id}
                    isPlaying={playingId === item.id}
                    onPreview={handlePreview}
                    onSave={handleSave}
                  />
                );
              } else {
                return (
                  <PlaylistRow
                    key={`playlist-${item.id}`}
                    playlist={item}
                    isLast={isLast}
                    isSaved={savedIds.has(item.id)}
                    onSave={handleSave}
                  />
                );
              }
            })}
      </div>
    </McpUseProvider>
  );
}
