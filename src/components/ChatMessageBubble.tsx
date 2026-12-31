import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CheckCheck,
  Copy,
  Download,
  Image as ImageIcon,
  MoreHorizontal,
  Reply,
  Share2,
  X,
  ZoomIn,
} from 'lucide-react';
import { playChatMenuSound, playChatReactSound } from '../lib/chatSounds';
import type { ChatMessage } from '../types';

export const CHAT_REACTION_EMOJIS = ['❤️', '👍', '😂', '😮', '🙏', '🔥'] as const;

export function formatWhatsAppTime(value: string | null | undefined): string {
  if (!value) return '';
  const normalized = String(value).replace(' ', 'T');
  const d = new Date(normalized.endsWith('Z') ? normalized : `${normalized}Z`);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function TypingDotsBubble({
  label,
  tone = 'royal',
}: {
  label: string;
  tone?: 'royal' | 'emerald';
}) {
  const dotClass = tone === 'emerald' ? 'bg-[#00A884]' : 'bg-[#075E54]';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
      className="flex items-start"
    >
      <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-xs border border-black/8 bg-white px-3.5 py-2 text-xs font-extrabold text-[#075E54] shadow-xs">
        <span>{label}</span>
        <span className="inline-flex items-center gap-1" aria-hidden="true">
          {[0, 1, 2].map((idx) => (
            <motion.span
              key={idx}
              className={`h-1.5 w-1.5 rounded-full ${dotClass}`}
              animate={{ y: [0, -4, 0], opacity: [0.45, 1, 0.45] }}
              transition={{
                duration: 0.78,
                repeat: Infinity,
                ease: 'easeInOut',
                delay: idx * 0.14,
              }}
            />
          ))}
        </span>
      </div>
    </motion.div>
  );
}

export function ChatMessageBubble({
  message,
  isMine,
  senderLabel,
  currentActorId,
  variant = 'user',
  onReact,
  onReply,
  notify,
}: {
  message: ChatMessage;
  isMine: boolean;
  senderLabel?: string;
  currentActorId: number;
  variant?: 'user' | 'admin';
  onReact: (messageId: number, emoji: string) => Promise<void> | void;
  onReply?: (message: ChatMessage) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 120, left: 24 });
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [copiedJustNow, setCopiedJustNow] = useState(false);
  const [burstEmoji, setBurstEmoji] = useState<string | null>(null);

  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const startPtRef = useRef<{ x: number; y: number } | null>(null);
  const didLongPressRef = useRef(false);
  const openedAtRef = useRef(0);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    };
  }, []);

  const clearHold = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    startPtRef.current = null;
  };

  const openActionMenu = () => {
    if (typeof window === 'undefined') return;
    const rect = bubbleRef.current?.getBoundingClientRect();
    const menuWidth = 296;
    const menuHeight = 140;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = rect
      ? isMine
        ? rect.right - menuWidth
        : rect.left
      : Math.max(12, (vw - menuWidth) / 2);
    left = Math.max(12, Math.min(left, vw - menuWidth - 12));

    let top = rect ? rect.top - menuHeight - 10 : Math.max(24, (vh - menuHeight) / 2);
    if (top < 14 && rect) {
      top = Math.min(vh - menuHeight - 14, rect.bottom + 10);
    }
    top = Math.max(14, Math.min(top, vh - menuHeight - 14));

    openedAtRef.current = Date.now();
    setMenuPos({ top, left });
    setMenuOpen(true);
    playChatMenuSound();
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(18);
      } catch {
        // ignore
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button === 2) return;
    didLongPressRef.current = false;
    startPtRef.current = { x: e.clientX, y: e.clientY };
    holdTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      openActionMenu();
    }, 360);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!startPtRef.current || !holdTimerRef.current) return;
    const dx = Math.abs(e.clientX - startPtRef.current.x);
    const dy = Math.abs(e.clientY - startPtRef.current.y);
    if (dx > 10 || dy > 10) {
      clearHold();
    }
  };

  const resolveAbsoluteUrl = (url: string) => {
    if (typeof window === 'undefined') return url;
    if (/^https?:\/\//i.test(url)) return url;
    return `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const buildCopyText = () => {
    const parts: string[] = [];
    if (message.message.trim()) parts.push(message.message.trim());
    if (message.image_url) parts.push(resolveAbsoluteUrl(message.image_url));
    return parts.join('\n');
  };

  const copyToClipboard = async (text: string, successLabel: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedJustNow(true);
      playChatMenuSound();
      notify(successLabel, 'success');
      window.setTimeout(() => setCopiedJustNow(false), 1200);
    } catch {
      notify('Could not copy message.', 'error');
    }
  };

  const handleCopy = async () => {
    const payload = buildCopyText();
    if (!payload) return;
    await copyToClipboard(payload, 'Message copied to clipboard!');
    setMenuOpen(false);
  };

  const handleShare = async () => {
    const text = message.message.trim();
    const imgAbs = message.image_url ? resolveAbsoluteUrl(message.image_url) : undefined;
    const sharePayload: ShareData = {
      title: 'HOOR-2027 Support Chat',
      ...(text ? { text } : {}),
      ...(imgAbs ? { url: imgAbs } : {}),
    };
    setMenuOpen(false);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(sharePayload);
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    const fallback = buildCopyText();
    if (fallback) {
      await copyToClipboard(fallback, 'Copied to clipboard for sharing!');
    }
  };

  const triggerReaction = async (emoji: string) => {
    setMenuOpen(false);
    setBurstEmoji(emoji);
    playChatReactSound();
    window.setTimeout(() => setBurstEmoji(null), 650);
    await onReact(message.id, emoji);
  };

  const reactionEntries = Object.entries(message.reactions || {}).filter(
    ([, ids]) => Array.isArray(ids) && ids.length > 0,
  );

  // WhatsApp authentic message bubble colors
  const bubbleColors = isMine
    ? 'rounded-tr-xs border border-[#BEE5B4] bg-[#D9FDD3] text-[#111B21]'
    : 'rounded-tl-xs border border-black/8 bg-white text-[#111B21]';

  // Read receipt status for outgoing messages
  const isRead =
    variant === 'admin'
      ? message.sender_role === 'admin' && message.is_read_by_user
      : message.sender_role === 'user' && message.is_read_by_admin;

  return (
    <>
      <motion.div
        layout="position"
        initial={{ opacity: 0, y: 10, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.7 }}
        className={`group relative flex w-full min-w-0 flex-col ${isMine ? 'items-end' : 'items-start'}`}
      >
        <div
          className={`flex min-w-0 max-w-[90%] items-end gap-1.5 sm:max-w-[80%] ${
            isMine ? 'flex-row-reverse' : 'flex-row'
          }`}
        >
          <motion.div
            ref={bubbleRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={clearHold}
            onPointerCancel={clearHold}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openActionMenu();
            }}
            style={{ WebkitTouchCallout: 'none' }}
            whileTap={{ scale: 0.975 }}
            className={`relative min-w-0 max-w-full select-none overflow-hidden touch-pan-y rounded-2xl px-3 py-2 text-[13.5px] leading-relaxed shadow-[0_1px_2px_rgba(11,20,26,0.13)] transition-shadow ${bubbleColors} ${
              menuOpen ? 'ring-2 ring-[#00A884] shadow-lg' : ''
            }`}
          >
            {senderLabel && !isMine && (
              <p className="mb-0.5 text-[11px] font-extrabold text-[#008069]">{senderLabel}</p>
            )}

            {/* Tagged Status Reply Snippet */}
            {message.reply_status && (
              <div className="mb-1.5 flex items-center gap-2 overflow-hidden rounded-xl border border-black/10 bg-black/[0.045] px-2.5 py-1.5 text-left">
                <span className="h-7 w-1 shrink-0 rounded-full bg-[#25D366]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[10.5px] font-extrabold text-[#008069]">
                    Status · Reply
                  </p>
                  <p className="truncate text-[11px] font-medium text-[#54656F]">
                    {message.reply_status.caption ||
                      (message.reply_status.media_type === 'image' ? 'Photo Status' : 'Text Update')}
                  </p>
                </div>
                {message.reply_status.media_type === 'image' && message.reply_status.image_url ? (
                  <img
                    src={message.reply_status.image_url}
                    alt="Tagged status"
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div
                    style={{ backgroundColor: message.reply_status.bg_color || '#075E54' }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold text-white"
                  >
                    Aa
                  </div>
                )}
              </div>
            )}

            {/* Quoted Reply Snippet */}
            {message.reply_to && (
              <div className="mb-1.5 flex items-center gap-2 overflow-hidden rounded-xl border border-black/10 bg-black/[0.045] px-2.5 py-1.5 text-left">
                <span className="h-7 w-1 shrink-0 rounded-full bg-[#00A884]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[10.5px] font-extrabold text-[#008069]">
                    {message.reply_to.sender_role === 'admin' ? 'Admin Support' : 'User'}
                  </p>
                  <p className="truncate text-[11px] font-medium text-[#54656F]">
                    {message.reply_to.message || (message.reply_to.image_url ? 'Photo' : 'Message')}
                  </p>
                </div>
                {message.reply_to.image_url && (
                  <img
                    src={message.reply_to.image_url}
                    alt="Quoted"
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 shrink-0 rounded object-cover"
                  />
                )}
              </div>
            )}

            {message.image_url && (
              <motion.button
                type="button"
                data-no-morph="true"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (didLongPressRef.current) return;
                  setLightboxOpen(true);
                }}
                className="group/img relative mb-1.5 block w-[220px] max-w-full overflow-hidden rounded-xl border border-black/8 bg-black/5 text-left sm:w-[270px]"
              >
                <img
                  src={message.image_url}
                  alt="Chat attachment"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  draggable={false}
                  className="block max-h-60 w-full object-cover transition duration-300 group-hover/img:scale-[1.03]"
                />
                <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-lg bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white">
                  <ZoomIn className="h-3 w-3" />
                  View
                </span>
              </motion.button>
            )}

            {message.message && (
              <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] font-medium text-[#111B21]">
                {message.message}
              </p>
            )}

            {/* Time + Read Receipt Checkmarks Row */}
            <div className="mt-1 flex items-center justify-end gap-1 text-[10px] font-semibold text-[#667781]">
              <span className="tabular-nums">{formatWhatsAppTime(message.created_at)}</span>
              {isMine && (
                <CheckCheck
                  className={`h-3.5 w-3.5 ${isRead ? 'text-[#53BDEB]' : 'text-[#667781]'}`}
                  aria-label={isRead ? 'Read' : 'Delivered'}
                />
              )}
            </div>

            {/* Floating Emoji Burst on react */}
            <AnimatePresence>
              {burstEmoji && (
                <motion.span
                  initial={{ opacity: 0, y: 0, scale: 0.5 }}
                  animate={{ opacity: 1, y: -32, scale: 1.65 }}
                  exit={{ opacity: 0, y: -48, scale: 0.9 }}
                  transition={{ duration: 0.55, ease: 'easeOut' }}
                  className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 text-2xl drop-shadow"
                >
                  {burstEmoji}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Subtle Quick Trigger Button */}
          <button
            type="button"
            data-no-morph="true"
            onClick={(e) => {
              e.stopPropagation();
              openActionMenu();
            }}
            aria-label="Message reactions and actions"
            className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white/90 text-[#54656F] opacity-75 shadow-xs transition hover:scale-105 hover:text-[#008069] sm:opacity-0 sm:group-hover:opacity-100"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* WhatsApp Reaction Pills */}
        <AnimatePresence>
          {reactionEntries.length > 0 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className={`relative z-10 -mt-1.5 flex flex-wrap gap-1 px-1 ${
                isMine ? 'justify-end' : 'justify-start'
              }`}
            >
              {reactionEntries.map(([emoji, userIds]) => {
                const reactedByMe = userIds.includes(currentActorId);
                return (
                  <motion.button
                    key={emoji}
                    type="button"
                    data-no-morph="true"
                    layout
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    whileHover={{ scale: 1.12 }}
                    whileTap={{ scale: 0.88 }}
                    transition={{ type: 'spring', stiffness: 480, damping: 22 }}
                    onClick={() => void triggerReaction(emoji)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-extrabold shadow-xs transition ${
                      reactedByMe
                        ? 'border-[#00A884] bg-[#E7FCEB] text-[#008069]'
                        : 'border-black/10 bg-white text-[#111B21]'
                    }`}
                  >
                    <span>{emoji}</span>
                    {userIds.length > 1 && (
                      <span className="tabular-nums text-[10px]">{userIds.length}</span>
                    )}
                  </motion.button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Portaled Hold / Long-Press Action & Reaction Menu */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {menuOpen && (
              <div
                className="fixed inset-0 z-[260]"
                onClick={() => {
                  if (Date.now() - openedAtRef.current < 260) return;
                  setMenuOpen(false);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                }}
              >
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 bg-black/30"
                />
                <motion.div
                  initial={{ opacity: 0, scale: 0.82, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.85, y: 8 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                  style={{ top: `${menuPos.top}px`, left: `${menuPos.left}px`, width: '296px' }}
                  onClick={(e) => e.stopPropagation()}
                  className="fixed z-10 overflow-hidden rounded-2xl border border-black/10 bg-white p-2.5 shadow-[0_24px_55px_-12px_rgba(11,20,26,0.45)]"
                >
                  {/* Reaction Emoji Row */}
                  <div className="flex items-center justify-between gap-1 rounded-xl bg-[#F0F2F5] p-1.5">
                    {CHAT_REACTION_EMOJIS.map((emoji, idx) => {
                      const active = (message.reactions?.[emoji] || []).includes(currentActorId);
                      return (
                        <motion.button
                          key={emoji}
                          type="button"
                          data-no-morph="true"
                          initial={{ opacity: 0, scale: 0.4, y: 6 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          transition={{
                            type: 'spring',
                            stiffness: 500,
                            damping: 20,
                            delay: idx * 0.025,
                          }}
                          whileHover={{ scale: 1.28, y: -3 }}
                          whileTap={{ scale: 0.84 }}
                          onClick={() => void triggerReaction(emoji)}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl text-xl transition ${
                            active ? 'bg-[#D9FDD3] ring-2 ring-[#00A884]' : 'hover:bg-white'
                          }`}
                          aria-label={`React ${emoji}`}
                        >
                          {emoji}
                        </motion.button>
                      );
                    })}
                  </div>

                  {/* Reply / Copy / Share Actions */}
                  <div className={`mt-2 grid gap-1.5 ${onReply ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    {onReply && (
                      <motion.button
                        type="button"
                        data-no-morph="true"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          setMenuOpen(false);
                          onReply(message);
                        }}
                        className="flex items-center justify-center gap-1 rounded-xl border border-black/10 bg-[#F7F8FA] px-2.5 py-2 text-xs font-extrabold text-[#111B21] transition hover:bg-[#EBEDF0]"
                      >
                        <Reply className="h-3.5 w-3.5 text-[#008069]" />
                        <span>Reply</span>
                      </motion.button>
                    )}

                    <motion.button
                      type="button"
                      data-no-morph="true"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => void handleCopy()}
                      className="flex items-center justify-center gap-1 rounded-xl border border-black/10 bg-[#F7F8FA] px-2.5 py-2 text-xs font-extrabold text-[#111B21] transition hover:bg-[#EBEDF0]"
                    >
                      {copiedJustNow ? (
                        <Check className="h-3.5 w-3.5 text-[#00A884]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-[#0B409C]" />
                      )}
                      <span>{copiedJustNow ? 'Copied' : 'Copy'}</span>
                    </motion.button>

                    <motion.button
                      type="button"
                      data-no-morph="true"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => void handleShare()}
                      className="flex items-center justify-center gap-1 rounded-xl border border-[#00A884]/30 bg-[#E7FCEB] px-2.5 py-2 text-xs font-extrabold text-[#008069] transition hover:bg-[#D9FDD3]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Share</span>
                    </motion.button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}

      {/* Portaled Photo Lightbox */}
      {typeof document !== 'undefined' &&
        message.image_url &&
        createPortal(
          <AnimatePresence>
            {lightboxOpen && (
              <div
                className="fixed inset-0 z-[270] flex items-center justify-center p-4"
                onClick={() => setLightboxOpen(false)}
              >
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 bg-[#0B141A]/90"
                />
                <motion.div
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#111B21] shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-white">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white/90">
                      <ImageIcon className="h-3.5 w-3.5 text-[#25D366]" />
                      Chat Photo
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-no-morph="true"
                        onClick={() => void handleShare()}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/12 px-2.5 text-[11px] font-bold text-white hover:bg-white/22"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Share</span>
                      </button>
                      <a
                        href={message.image_url}
                        download
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#00A884] px-2.5 text-[11px] font-bold text-white hover:bg-[#008069]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Save</span>
                      </a>
                      <button
                        type="button"
                        data-no-morph="true"
                        onClick={() => setLightboxOpen(false)}
                        aria-label="Close photo preview"
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/12 text-white hover:bg-white/22"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-1 items-center justify-center overflow-auto bg-black/50 p-2">
                    <img
                      src={message.image_url}
                      alt="Full size chat attachment"
                      referrerPolicy="no-referrer"
                      className="max-h-[75vh] w-auto rounded-xl object-contain"
                    />
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
