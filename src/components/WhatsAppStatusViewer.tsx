import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Eye, Heart, Loader2, Send, Trash2, X } from 'lucide-react';
import { api, formatDateTime, HOOR_LOGO_PATH } from '../lib/api';
import { playChatLikeSound, playChatStatusSound, playChatTickSound } from '../lib/chatSounds';
import type { ChatStatusItem, ChatStatusLiker, ChatStatusViewer } from '../types';
import { NftAvatar } from './NftAvatar';

const STORY_DURATION_MS = 6500;

export function WhatsAppStatusViewer({
  open,
  statuses,
  initialIndex = 0,
  siteName,
  siteLogoUrl,
  isAdmin = false,
  chatBlocked = false,
  onClose,
  onViewed,
  onToggleLike,
  onReplyStatus,
  onDeleteStatus,
}: {
  open: boolean;
  statuses: ChatStatusItem[];
  initialIndex?: number;
  siteName: string;
  siteLogoUrl?: string;
  isAdmin?: boolean;
  chatBlocked?: boolean;
  onClose: () => void;
  onViewed?: (statusId: number) => void;
  onToggleLike?: (statusId: number) => Promise<void> | void;
  onReplyStatus?: (status: ChatStatusItem, text: string) => Promise<void> | void;
  onDeleteStatus?: (statusId: number) => Promise<void>;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replyFocused, setReplyFocused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [likingBusy, setLikingBusy] = useState(false);

  const [insightsOpen, setInsightsOpen] = useState(false);
  const [insightsTab, setInsightsTab] = useState<'views' | 'likes'>('views');
  const [viewers, setViewers] = useState<ChatStatusViewer[]>([]);
  const [likers, setLikers] = useState<ChatStatusLiker[]>([]);
  const [loadingInsights, setLoadingInsights] = useState(false);

  const current = statuses[index];

  useEffect(() => {
    if (open) {
      setIndex(Math.min(Math.max(0, initialIndex), Math.max(0, statuses.length - 1)));
      setProgress(0);
      setPaused(false);
      setReplyFocused(false);
      setReplyText('');
      setInsightsOpen(false);
      playChatStatusSound();
    }
  }, [open, initialIndex, statuses.length]);

  useEffect(() => {
    if (!open || !current || isAdmin) return;
    void api(`/api/chat/statuses/${current.id}/view`, { method: 'POST' })
      .then(() => {
        onViewed?.(current.id);
      })
      .catch(() => {});
  }, [open, current?.id, isAdmin, onViewed]);

  const goNext = useCallback(() => {
    setProgress(0);
    setReplyText('');
    if (index + 1 < statuses.length) {
      setIndex((i) => i + 1);
    } else {
      onClose();
    }
  }, [index, statuses.length, onClose]);

  const goPrev = useCallback(() => {
    setProgress(0);
    setReplyText('');
    if (index > 0) {
      setIndex((i) => i - 1);
    }
  }, [index]);

  useEffect(() => {
    if (!open || !current || paused || replyFocused || insightsOpen || sendingReply) return;
    const stepMs = 50;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / STORY_DURATION_MS) * 100;
        if (next >= 100) {
          window.setTimeout(goNext, 0);
          return 100;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [open, current, paused, replyFocused, insightsOpen, sendingReply, goNext]);

  const openInsights = async (defaultTab: 'views' | 'likes' = 'views') => {
    if (!current || !isAdmin) return;
    setInsightsTab(defaultTab);
    setInsightsOpen(true);
    setLoadingInsights(true);
    try {
      const res = await api<{ viewers: ChatStatusViewer[]; likers: ChatStatusLiker[] }>(
        `/api/admin/chat/statuses/${current.id}/views`,
      );
      setViewers(res.viewers || []);
      setLikers(res.likers || []);
    } catch {
      setViewers([]);
      setLikers([]);
    } finally {
      setLoadingInsights(false);
    }
  };

  const handleLikeClick = async () => {
    if (!current || !onToggleLike || likingBusy) return;
    setLikingBusy(true);
    playChatLikeSound();
    try {
      await onToggleLike(current.id);
    } finally {
      setLikingBusy(false);
    }
  };

  const handleSubmitReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!current || !onReplyStatus || sendingReply || chatBlocked) return;
    const text = replyText.trim();
    if (!text) return;
    setSendingReply(true);
    try {
      await onReplyStatus(current, text);
      setReplyText('');
      setReplyFocused(false);
      onClose();
    } finally {
      setSendingReply(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && current && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[280] flex items-center justify-center bg-[#0B141A]"
        >
          <div className="relative flex h-full w-full max-w-md flex-col overflow-hidden bg-[#111B21] shadow-2xl sm:h-[92vh] sm:rounded-3xl">
            {/* Segmented Progress Bars */}
            <div className="relative z-20 flex gap-1.5 px-3 pt-3">
              {statuses.map((st, idx) => {
                const widthPct = idx < index ? 100 : idx === index ? progress : 0;
                return (
                  <div key={st.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                    <div
                      style={{ width: `${widthPct}%` }}
                      className="h-full rounded-full bg-white transition-[width] duration-75 ease-linear"
                    />
                  </div>
                );
              })}
            </div>

            {/* Header Bar */}
            <div className="relative z-20 flex items-center justify-between gap-2 px-3.5 py-3 text-white">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src={siteLogoUrl || HOOR_LOGO_PATH}
                  alt={siteName}
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 shrink-0 rounded-full border-2 border-[#25D366] object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold">{siteName} Official</p>
                  <p className="truncate text-[11px] font-medium text-white/75">
                    {formatDateTime(current.created_at)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {isAdmin && onDeleteStatus && (
                  <button
                    type="button"
                    data-no-morph="true"
                    onClick={async () => {
                      await onDeleteStatus(current.id);
                      if (statuses.length <= 1) onClose();
                      else setIndex((i) => Math.max(0, i - 1));
                    }}
                    aria-label="Delete status"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-600/80 text-white hover:bg-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  data-no-morph="true"
                  onClick={onClose}
                  aria-label="Close status viewer"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/22"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Story Body */}
            <div
              className="relative flex flex-1 select-none items-center justify-center overflow-hidden"
              onPointerDown={() => setPaused(true)}
              onPointerUp={() => setPaused(false)}
              onPointerCancel={() => setPaused(false)}
            >
              {current.media_type === 'image' && current.image_url ? (
                <img
                  src={current.image_url}
                  alt={current.caption || 'Status Update'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              ) : (
                <div
                  style={{ backgroundColor: current.bg_color || '#075E54' }}
                  className="flex h-full w-full items-center justify-center p-8 text-center"
                >
                  <p className="max-w-sm whitespace-pre-wrap break-words text-2xl font-extrabold leading-relaxed text-white drop-shadow">
                    {current.caption}
                  </p>
                </div>
              )}

              {/* Left / Right Tap Zones */}
              <button
                type="button"
                data-no-morph="true"
                onClick={goPrev}
                aria-label="Previous status"
                className="absolute inset-y-0 left-0 z-10 w-1/3"
              />
              <button
                type="button"
                data-no-morph="true"
                onClick={goNext}
                aria-label="Next status"
                className="absolute inset-y-0 right-0 z-10 w-2/3"
              />

              {/* Subtle Nav Chevrons on Desktop */}
              {index > 0 && (
                <button
                  type="button"
                  data-no-morph="true"
                  onClick={goPrev}
                  className="absolute left-2.5 top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/70 sm:flex"
                  aria-label="Previous"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}
              <button
                type="button"
                data-no-morph="true"
                onClick={goNext}
                className="absolute right-2.5 top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/70 sm:flex"
                aria-label="Next"
              >
                <ChevronRight className="h-5 w-5" />
              </button>

              {/* Caption Scrim Overlay for Photo Status */}
              {current.media_type === 'image' && current.caption && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-5 pb-5 pt-12 text-center">
                  <p className="whitespace-pre-wrap text-sm font-semibold leading-relaxed text-white">
                    {current.caption}
                  </p>
                </div>
              )}
            </div>

            {/* Footer Actions: Admin Insights OR User Like + Reply to Status */}
            {isAdmin ? (
              <div className="relative z-20 flex items-center justify-center gap-2.5 border-t border-white/10 bg-[#0B141A] px-4 py-3">
                <button
                  type="button"
                  data-no-morph="true"
                  onClick={() => void openInsights('views')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-4 py-1.5 text-xs font-extrabold text-white transition hover:bg-white/22"
                >
                  <Eye className="h-4 w-4 text-[#25D366]" />
                  <span className="tabular-nums">{current.views_count || 0} views</span>
                </button>
                <button
                  type="button"
                  data-no-morph="true"
                  onClick={() => void openInsights('likes')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-4 py-1.5 text-xs font-extrabold text-white transition hover:bg-white/22"
                >
                  <Heart className="h-4 w-4 fill-rose-500 text-rose-500" />
                  <span className="tabular-nums">{current.likes_count || 0} likes</span>
                </button>
              </div>
            ) : (
              <div className="relative z-20 border-t border-white/10 bg-[#0B141A]/95 px-3 py-2.5">
                <form
                  onSubmit={(e) => void handleSubmitReply(e)}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={replyText}
                    disabled={chatBlocked || sendingReply}
                    maxLength={800}
                    onFocus={() => setReplyFocused(true)}
                    onBlur={() => setReplyFocused(false)}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      chatBlocked
                        ? 'Live chat blocked by Admin'
                        : 'Reply to status…'
                    }
                    className="h-11 min-w-0 flex-1 rounded-full border border-white/20 bg-white/10 px-4 text-sm font-medium text-white outline-none placeholder:text-white/60 focus:border-[#25D366] focus:bg-white/15 disabled:opacity-50"
                  />

                  {replyText.trim() && !chatBlocked && (
                    <motion.button
                      type="submit"
                      data-no-morph="true"
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      whileTap={{ scale: 0.88 }}
                      disabled={sendingReply}
                      aria-label="Send reply to chat"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-white shadow-md hover:bg-[#008069] disabled:opacity-50"
                    >
                      {sendingReply ? (
                        <Loader2 className="h-4.5 w-4.5 animate-spin" />
                      ) : (
                        <Send className="h-4.5 w-4.5" />
                      )}
                    </motion.button>
                  )}

                  <motion.button
                    type="button"
                    data-no-morph="true"
                    whileTap={{ scale: 0.84 }}
                    disabled={likingBusy}
                    onClick={() => void handleLikeClick()}
                    aria-label={current.liked_by_me ? 'Unlike status' : 'Like status'}
                    className={`flex h-11 items-center gap-1.5 rounded-full border px-3.5 text-xs font-extrabold transition ${
                      current.liked_by_me
                        ? 'border-rose-400 bg-rose-500/25 text-rose-200'
                        : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    <Heart
                      className={`h-4.5 w-4.5 transition-transform ${
                        current.liked_by_me ? 'scale-110 fill-rose-500 text-rose-500' : 'text-white'
                      }`}
                    />
                    <span className="tabular-nums">{current.likes_count || 0}</span>
                  </motion.button>
                </form>
              </div>
            )}

            {/* Admin Views & Likes Bottom Sheet */}
            <AnimatePresence>
              {isAdmin && insightsOpen && (
                <motion.div
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                  className="absolute inset-x-0 bottom-0 z-30 flex max-h-[68%] flex-col rounded-t-3xl bg-white text-[#111B21] shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-black/10 bg-[#008069] px-4 py-2.5 text-white">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-no-morph="true"
                        onClick={() => {
                          playChatTickSound();
                          setInsightsTab('views');
                        }}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold transition ${
                          insightsTab === 'views' ? 'bg-white text-[#008069]' : 'text-white/80 hover:text-white'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Views ({viewers.length})</span>
                      </button>
                      <button
                        type="button"
                        data-no-morph="true"
                        onClick={() => {
                          playChatTickSound();
                          setInsightsTab('likes');
                        }}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold transition ${
                          insightsTab === 'likes' ? 'bg-white text-rose-600' : 'text-white/80 hover:text-white'
                        }`}
                      >
                        <Heart className="h-3.5 w-3.5" />
                        <span>Likes ({likers.length})</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      data-no-morph="true"
                      onClick={() => setInsightsOpen(false)}
                      className="rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex-1 divide-y divide-black/6 overflow-y-auto p-3">
                    {loadingInsights ? (
                      <p className="py-6 text-center text-xs font-semibold text-[#54656F]">
                        Loading details…
                      </p>
                    ) : insightsTab === 'views' ? (
                      viewers.length === 0 ? (
                        <p className="py-6 text-center text-xs font-semibold text-[#54656F]">
                          No users have viewed this status yet.
                        </p>
                      ) : (
                        viewers.map((v) => (
                          <div key={v.user_id} className="flex items-center gap-3 py-2.5">
                            <NftAvatar seed={v.avatar_seed} name={v.full_name} size={38} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-extrabold text-[#111B21]">
                                {v.full_name}
                              </p>
                              <p className="tabular-nums text-[11px] font-medium text-[#54656F]">
                                {v.mobile}
                              </p>
                            </div>
                            <span className="text-[10.5px] font-semibold text-[#667781]">
                              {formatDateTime(v.viewed_at)}
                            </span>
                          </div>
                        ))
                      )
                    ) : likers.length === 0 ? (
                      <p className="py-6 text-center text-xs font-semibold text-[#54656F]">
                        No likes on this status yet.
                      </p>
                    ) : (
                      likers.map((l) => (
                        <div key={l.user_id} className="flex items-center gap-3 py-2.5">
                          <NftAvatar seed={l.avatar_seed} name={l.full_name} size={38} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-extrabold text-[#111B21]">
                              {l.full_name}
                            </p>
                            <p className="tabular-nums text-[11px] font-medium text-[#54656F]">
                              {l.mobile}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-rose-600">
                            <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />
                            <span>{formatDateTime(l.liked_at)}</span>
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
