import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  ImageBackground,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../src/context/AppContext";
import type { ReelCommentRow, ReelRow } from "../src/api/types";
import {
  fetchReelComments,
  postReelComment,
  toggleReelLikeApi,
} from "../src/api/client";
import { ErrorState, LoadingState } from "../src/components/ui";

function applyPlayerAudio(
  player: ReturnType<typeof useVideoPlayer>,
  opts: { muted: boolean; active: boolean }
) {
  const shouldMute = opts.muted || !opts.active;
  try {
    player.loop = true;
    player.volume = 1;
    // Take audio focus so iOS silent switch / other apps don't keep reels silent.
    player.audioMixingMode = shouldMute ? "auto" : "doNotMix";
    player.muted = shouldMute;
    if (opts.active) {
      player.play();
    } else {
      player.pause();
      player.currentTime = 0;
    }
  } catch {
    /* web/native race */
  }
}

function ReelClip({
  item,
  active,
  pageHeight,
  muted,
  onToggleMute,
  likeCount,
  likedByMe,
  commentCount,
  onLike,
  onShare,
  onOpenComments,
}: {
  item: ReelRow;
  active: boolean;
  pageHeight: number;
  muted: boolean;
  onToggleMute: () => void;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
  onLike: () => void;
  onShare: () => void;
  onOpenComments: () => void;
}) {
  const hasVideo = Boolean(item.videoUrl?.trim());
  // Always bootstrap muted — browsers block unmuted autoplay; unmute on tap.
  const player = useVideoPlayer(hasVideo ? item.videoUrl : null, (p) => {
    p.loop = true;
    p.volume = 1;
    p.muted = true;
    p.audioMixingMode = "auto";
  });

  useEffect(() => {
    if (!hasVideo) return;
    applyPlayerAudio(player, { muted, active });
  }, [active, hasVideo, muted, player]);

  // Web / native often need a second play() after the <video> mounts.
  useEffect(() => {
    if (!active || !hasVideo) return;
    const t = setTimeout(() => {
      applyPlayerAudio(player, { muted, active: true });
    }, 150);
    return () => clearTimeout(t);
  }, [active, hasVideo, muted, player]);

  /** Unmute must run inside the tap handler (user gesture) or web stays silent. */
  const handleSoundPress = () => {
    const nextMuted = !muted;
    if (hasVideo && active) {
      try {
        player.volume = 1;
        player.audioMixingMode = nextMuted ? "auto" : "doNotMix";
        player.muted = nextMuted;
        player.play();
      } catch {
        /* ignore */
      }
    }
    onToggleMute();
  };

  const poster =
    item.posterUrl ||
    "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=900&q=80";

  return (
    <View style={{ height: pageHeight, width: "100%", backgroundColor: "#000" }}>
      {hasVideo ? (
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={false}
          playsInline
        />
      ) : (
        <ImageBackground source={{ uri: poster }} style={StyleSheet.absoluteFill} />
      )}

      {/* Right action rail — likes / comment / share / sound */}
      <View style={styles.actionRail}>
        <Pressable onPress={onLike} style={styles.actionBtn} hitSlop={8}>
          <Ionicons
            name={likedByMe ? "heart" : "heart-outline"}
            size={28}
            color={likedByMe ? "#F43F5E" : "#fff"}
          />
          <Text style={styles.actionCount}>{likeCount}</Text>
        </Pressable>
        <Pressable onPress={onOpenComments} style={styles.actionBtn} hitSlop={8}>
          <Ionicons name="chatbubble-ellipses-outline" size={26} color="#fff" />
          <Text style={styles.actionCount}>{commentCount}</Text>
        </Pressable>
        <Pressable onPress={onShare} style={styles.actionBtn} hitSlop={8}>
          <Ionicons name="share-social-outline" size={26} color="#fff" />
          <Text style={styles.actionCount}>Share</Text>
        </Pressable>
        <Pressable onPress={handleSoundPress} style={styles.actionBtn} hitSlop={8}>
          <Ionicons
            name={muted ? "volume-mute" : "volume-high"}
            size={26}
            color={muted ? "#fff" : "#D4AF37"}
          />
          <Text style={styles.actionCount}>{muted ? "Tap sound" : "Sound on"}</Text>
        </Pressable>
      </View>

      <View style={[styles.overlay, active && styles.overlayActive]}>
        <Text style={styles.kicker}>REEL</Text>
        <Text style={styles.title}>{item.title || "Salon reel"}</Text>
        {item.caption ? <Text style={styles.caption}>{item.caption}</Text> : null}
        {!hasVideo ? (
          <Text style={styles.caption}>No video file on this reel yet.</Text>
        ) : null}
        {Platform.OS === "web" && active ? (
          <Text style={styles.hint}>Swipe up for the next clip</Text>
        ) : null}
      </View>
    </View>
  );
}

export default function ReelsScreen() {
  const { ready, bundle, error, refresh, sessionToken, showFlash } = useApp();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const pageHeight = Math.max(windowHeight, 1);
  const initialReels = bundle?.reels ?? [];
  const [reels, setReels] = useState<ReelRow[]>(initialReels);
  const [activeId, setActiveId] = useState<string | null>(initialReels[0]?.id ?? null);
  // Start muted so autoplay works; user tap unlocks real audio (web + iOS).
  const [muted, setMuted] = useState(true);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [comments, setComments] = useState<ReelCommentRow[]>([]);
  const [commentDraft, setCommentDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 70 }).current;

  useEffect(() => {
    setReels(bundle?.reels ?? []);
    if (!activeId && bundle?.reels?.[0]?.id) {
      setActiveId(bundle.reels[0].id);
    }
  }, [bundle?.reels, activeId]);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: Array<{ item?: ReelRow }> }) => {
      const first = viewableItems[0]?.item;
      if (first?.id) setActiveId(first.id);
    },
    []
  );

  const activeReel = useMemo(
    () => reels.find((r) => r.id === activeId) ?? null,
    [reels, activeId]
  );

  const openComments = useCallback(
    async (reelId: string) => {
      setCommentsOpen(true);
      setCommentsLoading(true);
      setCommentDraft("");
      try {
        const res = await fetchReelComments(reelId);
        setComments(res.comments);
      } catch {
        setComments([]);
      } finally {
        setCommentsLoading(false);
      }
    },
    []
  );

  const handleLike = useCallback(
    async (reelId: string) => {
      if (!sessionToken) {
        showFlash({
          title: "Sign in to like",
          body: "Log in with your PIN to like reels.",
          tone: "info",
        });
        return;
      }
      setReels((prev) =>
        prev.map((r) => {
          if (r.id !== reelId) return r;
          const liked = !r.likedByMe;
          return {
            ...r,
            likedByMe: liked,
            likeCount: Math.max(0, (r.likeCount ?? 0) + (liked ? 1 : -1)),
          };
        })
      );
      try {
        const res = await toggleReelLikeApi(reelId, sessionToken);
        setReels((prev) =>
          prev.map((r) =>
            r.id === reelId
              ? { ...r, likedByMe: res.liked, likeCount: res.likeCount }
              : r
          )
        );
      } catch {
        /* keep optimistic */
      }
    },
    [sessionToken, showFlash]
  );

  const handleShare = useCallback(async (item: ReelRow) => {
    try {
      await Share.share({
        message: `${item.title || "Salon reel"}${
          item.caption ? `\n${item.caption}` : ""
        }`,
      });
    } catch {
      /* cancelled */
    }
  }, []);

  const submitComment = useCallback(async () => {
    if (!activeReel || !commentDraft.trim()) return;
    if (!sessionToken) {
      showFlash({
        title: "Sign in to comment",
        body: "Log in with your PIN to leave a comment.",
        tone: "info",
      });
      return;
    }
    setPosting(true);
    try {
      const res = await postReelComment(
        activeReel.id,
        commentDraft.trim(),
        sessionToken
      );
      setComments((prev) => [res.comment, ...prev]);
      setCommentDraft("");
      setReels((prev) =>
        prev.map((r) =>
          r.id === activeReel.id
            ? { ...r, commentCount: (r.commentCount ?? 0) + 1 }
            : r
        )
      );
    } catch (e) {
      showFlash({
        title: "Could not post",
        body: e instanceof Error ? e.message : "Try again",
        tone: "danger",
      });
    } finally {
      setPosting(false);
    }
  }, [activeReel, commentDraft, sessionToken, showFlash]);

  if (!ready) return <LoadingState label="Loading reels…" />;
  if (error && !bundle) return <ErrorState message={error} onRetry={() => void refresh()} />;

  if (!reels.length) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Pressable onPress={() => router.back()} style={styles.backChip}>
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>
        <Text style={styles.emptyTitle}>No reels yet</Text>
        <Text style={styles.muted}>Publish clips from salon App dashboard → Reels.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <View style={[styles.topBar, { paddingTop: insets.top + 6 }]}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>
        <Text style={styles.topTitle}>Reels</Text>
        <Text style={styles.topMeta}>
          {(reels.findIndex((r) => r.id === activeId) + 1) || 1}/{reels.length}
        </Text>
      </View>

      <FlatList
        style={{ flex: 1 }}
        data={reels}
        keyExtractor={(i) => i.id}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={pageHeight}
        snapToAlignment="start"
        disableIntervalMomentum
        decelerationRate="fast"
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        getItemLayout={(_, index) => ({
          length: pageHeight,
          offset: pageHeight * index,
          index,
        })}
        renderItem={({ item }) => (
          <ReelClip
            item={item}
            active={item.id === activeId}
            pageHeight={pageHeight}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            likeCount={item.likeCount ?? 0}
            likedByMe={Boolean(item.likedByMe)}
            commentCount={item.commentCount ?? 0}
            onLike={() => void handleLike(item.id)}
            onShare={() => void handleShare(item)}
            onOpenComments={() => void openComments(item.id)}
          />
        )}
      />

      <Modal
        visible={commentsOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setCommentsOpen(false)}
      >
        <View style={styles.commentsSheet}>
          <View style={styles.commentsPanel}>
            <View style={styles.commentsHeader}>
              <Text style={styles.commentsTitle}>Comments</Text>
              <Pressable onPress={() => setCommentsOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color="#0f172a" />
              </Pressable>
            </View>
            {commentsLoading ? (
              <ActivityIndicator style={{ marginVertical: 24 }} />
            ) : comments.length === 0 ? (
              <Text style={styles.commentsEmpty}>No comments yet — be the first.</Text>
            ) : (
              <FlatList
                data={comments}
                keyExtractor={(c) => c.id}
                style={{ maxHeight: 320 }}
                renderItem={({ item: c }) => (
                  <View style={styles.commentRow}>
                    <Text style={styles.commentAuthor}>{c.authorName}</Text>
                    <Text style={styles.commentBody}>{c.body}</Text>
                  </View>
                )}
              />
            )}
            <View style={styles.commentComposer}>
              <TextInput
                value={commentDraft}
                onChangeText={setCommentDraft}
                placeholder="Add a comment…"
                placeholderTextColor="#94a3b8"
                style={styles.commentInput}
                maxLength={500}
              />
              <Pressable
                onPress={() => void submitComment()}
                disabled={posting || !commentDraft.trim()}
                style={[
                  styles.commentSend,
                  (!commentDraft.trim() || posting) && { opacity: 0.5 },
                ]}
              >
                <Text style={styles.commentSendText}>{posting ? "…" : "Post"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 5,
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  topTitle: { color: "#fff", fontWeight: "800", fontSize: 16 },
  topMeta: {
    color: "rgba(255,255,255,0.7)",
    fontWeight: "700",
    minWidth: 40,
    textAlign: "right",
  },
  backChip: {
    position: "absolute",
    top: 56,
    left: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  backText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  actionRail: {
    position: "absolute",
    right: 12,
    bottom: 140,
    zIndex: 4,
    gap: 18,
    alignItems: "center",
  },
  actionBtn: { alignItems: "center", gap: 2 },
  actionCount: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowRadius: 4,
  },
  overlay: {
    position: "absolute",
    left: 0,
    right: 72,
    bottom: 0,
    padding: 20,
    paddingBottom: 48,
    backgroundColor: "transparent",
  },
  overlayActive: {},
  kicker: {
    color: "#D4AF37",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 2,
    marginBottom: 6,
  },
  title: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "800",
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowRadius: 6,
  },
  caption: {
    color: "#e2e8f0",
    marginTop: 8,
    fontSize: 15,
    lineHeight: 21,
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowRadius: 4,
  },
  hint: {
    color: "rgba(255,255,255,0.65)",
    marginTop: 12,
    fontSize: 13,
    fontWeight: "600",
  },
  center: {
    flex: 1,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 8,
  },
  emptyTitle: { color: "#fff", fontSize: 20, fontWeight: "800" },
  muted: { color: "#94a3b8", textAlign: "center", lineHeight: 20 },
  commentsSheet: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  commentsPanel: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
    paddingBottom: 28,
    gap: 10,
  },
  commentsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  commentsTitle: { fontSize: 17, fontWeight: "800", color: "#0f172a" },
  commentsEmpty: {
    color: "#64748b",
    textAlign: "center",
    paddingVertical: 20,
  },
  commentRow: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e2e8f0",
  },
  commentAuthor: { fontWeight: "800", color: "#0f172a", fontSize: 13 },
  commentBody: { color: "#334155", marginTop: 2, lineHeight: 18 },
  commentComposer: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    marginTop: 4,
  },
  commentInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#0f172a",
  },
  commentSend: {
    backgroundColor: "#4A0A12",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  commentSendText: { color: "#fff", fontWeight: "800" },
});
