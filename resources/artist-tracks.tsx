import { useState, useRef, useEffect } from "react";
import {
  McpUseProvider,
  useWidget,
  useCallTool,
  Image,
  type WidgetMetadata,
} from "mcp-use/react";
import { Button } from "@openai/apps-sdk-ui/components/Button";
import { Heart, HeartFilled, PlayCircleFilled } from "@openai/apps-sdk-ui/components/Icon";
import { ShimmerText } from "@openai/apps-sdk-ui/components/ShimmerText";
import { z } from "zod";

// ─── Schema ──────────────────────────────────────────────────────────────────

const trackSchema = z.object({
  id: z.number(),
  title: z.string(),
  artist: z.string(),
  url: z.string(),
  artwork_url: z.string().nullable(),
  plays: z.number().nullable(),
  likes: z.number().nullable(),
});

const propsSchema = z.object({
  tracks: z.array(trackSchema),
});

export const widgetMetadata: WidgetMetadata = {
  description: "Spotify-style SoundCloud track list with preview playback",
  props: propsSchema,
  exposeAsTool: false,
};

type Props = z.infer<typeof propsSchema>;
type Track = z.infer<typeof trackSchema>;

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
        width: 52,
        height: 52,
        borderRadius: 8,
        background: `linear-gradient(135deg, #ff5500 0%, #cc3a00 100%)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="rgba(255,255,255,0.85)">
        <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
      </svg>
    </div>
  );
}

function SkeletonRow({ isLast }: { isLast: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 16px",
        borderBottom: isLast ? "none" : `1px solid ${BORDER}`,
      }}
    >
      <div className="skeleton-box" style={{ width: 16, flexShrink: 0 }} />
      <div
        className="skeleton-box"
        style={{ width: 52, height: 52, borderRadius: 8, flexShrink: 0 }}
      />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 7 }}>
        <div style={{ width: "58%" }}>
          <ShimmerText as="div" className="">&nbsp;</ShimmerText>
        </div>
        <div style={{ width: "38%" }}>
          <ShimmerText as="div" className="">&nbsp;</ShimmerText>
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <div className="skeleton-box" style={{ width: 74, height: 26, borderRadius: 99 }} />
        <div className="skeleton-box" style={{ width: 28, height: 28, borderRadius: "50%" }} />
        <div className="skeleton-box" style={{ width: 28, height: 28, borderRadius: "50%" }} />
      </div>
    </div>
  );
}

interface TrackRowProps {
  track: Track;
  index: number;
  isLast: boolean;
  isSaved: boolean;
  isLoadingPreview: boolean;
  isPlaying: boolean;
  onPreview: (id: number) => void;
  onSave: (id: number) => void;
}

function TrackRow({
  track,
  index,
  isLast,
  isSaved,
  isLoadingPreview,
  isPlaying,
  onPreview,
  onSave,
}: TrackRowProps) {
  const [hovered, setHovered] = useState(false);
  const playCount = formatCount(track.plays);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 16px",
        borderBottom: isLast ? "none" : `1px solid ${BORDER}`,
        backgroundColor: hovered ? SURFACE : "transparent",
        transition: "background-color 0.12s ease",
        cursor: "default",
      }}
    >
      {/* Track number */}
      <div
        style={{
          width: 16,
          textAlign: "right",
          fontSize: 11,
          color: isPlaying ? ORANGE : TEXT_SECONDARY,
          flexShrink: 0,
          fontVariantNumeric: "tabular-nums",
          transition: "color 0.15s",
        }}
      >
        {isPlaying ? "▶" : index + 1}
      </div>

      {/* Album art */}
      {track.artwork_url ? (
        <Image
          src={track.artwork_url}
          alt={track.title}
          style={{
            width: 52,
            height: 52,
            borderRadius: 8,
            objectFit: "cover",
            flexShrink: 0,
            display: "block",
            outline: isPlaying ? `2px solid ${ORANGE}` : "none",
            outlineOffset: 1,
            transition: "outline 0.15s",
          }}
        />
      ) : (
        <MusicNotePlaceholder />
      )}

      {/* Title + artist */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          gap: 3,
        }}
      >
        <div
          style={{
            fontSize: 13.5,
            fontWeight: 500,
            color: isPlaying ? ORANGE : TEXT_PRIMARY,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            lineHeight: 1.3,
            transition: "color 0.15s",
          }}
        >
          {track.title}
        </div>
        <div
          style={{
            fontSize: 11.5,
            color: TEXT_SECONDARY,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            lineHeight: 1.3,
          }}
        >
          {track.artist}
          {playCount && (
            <span style={{ marginLeft: 6, opacity: 0.7 }}>· {playCount} plays</span>
          )}
        </div>
      </div>

      {/* Controls */}
      <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
        {/* Preview / Stop pill */}
        <Button
          variant={isPlaying ? "soft" : "outline"}
          color={isPlaying ? "secondary" : "secondary"}
          pill
          size="2xs"
          loading={isLoadingPreview}
          onClick={() => onPreview(track.id)}
        >
          {isPlaying ? "◼ Stop" : "Preview"}
        </Button>

        {/* Save / heart */}
        <Button
          variant="ghost"
          color="secondary"
          uniform
          size="sm"
          onClick={() => onSave(track.id)}
          aria-label={isSaved ? "Remove from library" : "Save to library"}
        >
          {isSaved ? (
            <HeartFilled width={15} height={15} style={{ color: ORANGE }} />
          ) : (
            <Heart width={15} height={15} />
          )}
        </Button>

        {/* Play on SoundCloud */}
        <Button
          variant="ghost"
          color="secondary"
          uniform
          size="sm"
          onClick={() => window.open(track.url, "_blank")}
          aria-label="Play on SoundCloud"
        >
          <PlayCircleFilled width={18} height={18} style={{ color: ORANGE }} />
        </Button>
      </div>
    </div>
  );
}

// ─── Main widget ──────────────────────────────────────────────────────────────

export default function ArtistTracksWidget() {
  const { props, isPending } = useWidget<Props>();
  const { callToolAsync } = useCallTool("play-track");

  // Cache of fetched preview URLs so repeat clicks don't re-fetch
  const previewUrlCache = useRef<Record<number, string>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [playingId, setPlayingId] = useState<number | null>(null);
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());

  // Clean up audio on unmount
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
    // Clicking the currently playing track stops it
    if (playingId === trackId) {
      stopAudio();
      return;
    }

    // Use cached URL if available
    const cached = previewUrlCache.current[trackId];
    if (cached) {
      playUrl(trackId, cached);
      return;
    }

    // Fetch preview URL from the server tool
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

  const handleSave = (trackId: number) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  };

  const skeletonCount = 3;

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
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "11px 16px 10px",
            borderBottom: `1px solid ${BORDER}`,
          }}
        >
          <svg width="18" height="12" viewBox="0 0 40 18" fill={ORANGE}>
            <ellipse cx="2.5" cy="13" rx="2.5" ry="5" />
            <ellipse cx="7" cy="10" rx="2.5" ry="8" />
            <ellipse cx="11.5" cy="8" rx="2.5" ry="10" />
            <ellipse cx="16" cy="9" rx="2.5" ry="9" />
            <rect x="18" y="4" width="22" height="14" rx="7" />
          </svg>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: TEXT_SECONDARY,
              letterSpacing: "0.07em",
              textTransform: "uppercase",
            }}
          >
            {isPending
              ? "Loading…"
              : `${props.tracks.length} Track${props.tracks.length !== 1 ? "s" : ""}`}
          </span>
        </div>

        {/* Track rows */}
        {isPending
          ? Array.from({ length: skeletonCount }, (_, i) => (
              <SkeletonRow key={i} isLast={i === skeletonCount - 1} />
            ))
          : props.tracks.map((track, index) => (
              <TrackRow
                key={track.id}
                track={track}
                index={index}
                isLast={index === props.tracks.length - 1}
                isSaved={savedIds.has(track.id)}
                isLoadingPreview={loadingId === track.id}
                isPlaying={playingId === track.id}
                onPreview={handlePreview}
                onSave={handleSave}
              />
            ))}
      </div>
    </McpUseProvider>
  );
}
