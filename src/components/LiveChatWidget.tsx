import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Ban,
  Headphones,
  ImagePlus,
  Loader2,
  MessageCircle,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api, uploadChatPhoto } from '../lib/api';
import {
  isChatMuted,
  playChatBlockedSound,
  playChatOpenSound,
  playChatReactSound,
  playChatReceiveSound,
  playChatSendSound,
  setChatMuted,
} from '../lib/chatSounds';
import { useChatSocket } from '../lib/useChatSocket';
import type { ChatWsEvent } from '../lib/useChatSocket';
import type { ChatMessage, PublicSettings, User } from '../types';
import { ChatMessageBubble, TypingDotsBubble } from './ChatMessageBubble';
import { Icon3DHeadset } from './Icons3D';

export function LiveChatWidget({
  user,
  settings,
  open,
  onOpenChange,
  onUserUpdate,
  notify,
}: {
  user: User;
  settings: PublicSettings;
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onUserUpdate: (u: User) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [chatBlocked, setChatBlocked] = useState(Boolean(user.is_chat_blocked));
  const [muted, setMuted] = useState(() => isChatMuted());
  const [adminTyping, setAdminTyping] = useState(false);

  const [pendingPhotoUrl, setPendingPhotoUrl] = useState<string | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [viewportBox, setViewportBox] = useState<{ top: number; height: number } | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    setChatBlocked(Boolean(user.is_chat_blocked));
  }, [user.is_chat_blocked]);

  const scrollToBottom = useCallback((smooth = true) => {
    window.requestAnimationFrame(() => {
      listEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    });
  }, []);

  // Track visualViewport on mobile so message input lifts seamlessly above virtual keyboard
  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      setViewportBox(null);
      return;
    }
    const vv = window.visualViewport;
    if (!vv) return;

    const syncViewport = () => {
      setViewportBox({ top: vv.offsetTop, height: vv.height });
      if (document.activeElement === inputRef.current) {
        window.setTimeout(() => scrollToBottom(false), 40);
      }
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, [open, scrollToBottom]);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl && pendingPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(pendingPreviewUrl);
      }
    };
  }, [pendingPreviewUrl]);

  const clearPendingPhoto = () => {
    if (pendingPreviewUrl && pendingPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(pendingPreviewUrl);
    }
    setPendingPreviewUrl(null);
    setPendingPhotoUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ messages: ChatMessage[]; is_chat_blocked: boolean }>('/api/chat/messages');
      setMessages(res.messages || []);
      setChatBlocked(Boolean(res.is_chat_blocked));
      setUnreadCount(0);
      scrollToBottom(false);
    } catch (err: any) {
      notify(err.message || 'Could not load live chat.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, scrollToBottom]);

  useEffect(() => {
    let active = true;
    void api<{ unread_count: number; is_chat_blocked: boolean }>('/api/chat/unread-count')
      .then((res) => {
        if (!active) return;
        setUnreadCount(Number(res.unread_count || 0));
        setChatBlocked(Boolean(res.is_chat_blocked));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user.id]);

  useEffect(() => {
    if (open) {
      playChatOpenSound();
      void loadMessages();
    }
  }, [open, loadMessages]);

  const handleWsEvent = useCallback(
    (evt: ChatWsEvent) => {
      if (evt.type === 'chat:connected') {
        if (typeof evt.is_chat_blocked === 'boolean') {
          setChatBlocked(evt.is_chat_blocked);
        }
        return;
      }

      if (evt.type === 'chat:status' && evt.userId === user.id) {
        if (typeof evt.is_chat_blocked === 'boolean') {
          setChatBlocked(evt.is_chat_blocked);
          onUserUpdate({ ...user, is_chat_blocked: evt.is_chat_blocked });
          if (evt.is_chat_blocked) {
            playChatBlockedSound();
            notify('Your live chat access has been blocked by the administrator.', 'error');
          } else {
            notify('Your live chat access has been restored.', 'success');
          }
        }
        return;
      }

      if (evt.type === 'chat:typing' && evt.sender_role === 'admin') {
        setAdminTyping(Boolean(evt.typing));
        if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
        if (evt.typing) {
          typingTimerRef.current = window.setTimeout(() => setAdminTyping(false), 3500);
          if (openRef.current) scrollToBottom(true);
        }
        return;
      }

      if (evt.type === 'chat:reaction' && evt.conversation_user_id === user.id) {
        setMessages((prev) =>
          prev.map((m) => (m.id === evt.messageId ? { ...m, reactions: evt.reactions } : m)),
        );
        return;
      }

      if (evt.type === 'chat:message' && evt.message.conversation_user_id === user.id) {
        const msg = evt.message;
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        if (msg.sender_role === 'admin') {
          setAdminTyping(false);
          playChatReceiveSound();
          if (openRef.current) {
            setUnreadCount(0);
            void api('/api/chat/messages').catch(() => {});
          } else {
            setUnreadCount((c) => c + 1);
          }
        }
        if (openRef.current) {
          scrollToBottom(true);
        }
      }
    },
    [notify, onUserUpdate, scrollToBottom, user],
  );

  const { connected, sendTyping } = useChatSocket({
    enabled: Boolean(user.id),
    identityKey: `user-${user.id}-${user.role}`,
    onEvent: handleWsEvent,
  });

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setChatMuted(next);
    if (!next) playChatOpenSound();
  };

  const handlePickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Only photo files are allowed.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify('Photo must be 5 MB or smaller.', 'error');
      return;
    }
    const localUrl = URL.createObjectURL(file);
    if (pendingPreviewUrl && pendingPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(pendingPreviewUrl);
    }
    setPendingPreviewUrl(localUrl);
    setPendingPhotoUrl(null);
    setUploadingPhoto(true);
    try {
      const uploadedUrl = await uploadChatPhoto(file);
      setPendingPhotoUrl(uploadedUrl);
    } catch (err: any) {
      notify(err.message || 'Could not upload photo.', 'error');
      clearPendingPhoto();
      if (err?.status === 403) setChatBlocked(true);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleReact = async (messageId: number, emoji: string) => {
    if (chatBlocked) return;
    try {
      const res = await api<{ reactions: Record<string, number[]> }>(
        `/api/chat/messages/${messageId}/react`,
        {
          method: 'POST',
          body: JSON.stringify({ emoji }),
        },
      );
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions: res.reactions } : m)),
      );
      playChatReactSound();
    } catch (err: any) {
      notify(err.message || 'Could not update reaction.', 'error');
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (sending || uploadingPhoto || chatBlocked) return;
    const text = draft.trim();
    if (!text && !pendingPhotoUrl) return;
    setSending(true);
    sendTyping(false);
    try {
      const res = await api<{ message: ChatMessage }>('/api/chat/messages', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          image_url: pendingPhotoUrl || undefined,
        }),
      });
      setDraft('');
      clearPendingPhoto();
      playChatSendSound();
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.message.id)) return prev;
        return [...prev, res.message];
      });
      scrollToBottom(true);
    } catch (err: any) {
      playChatBlockedSound();
      notify(err.message || 'Could not send message.', 'error');
      if (err?.status === 403) {
        setChatBlocked(true);
      }
    } finally {
      setSending(false);
    }
  };

  if (typeof document === 'undefined') return null;

  const canSend = !sending && !uploadingPhoto && (Boolean(draft.trim()) || Boolean(pendingPhotoUrl));

  return createPortal(
    <>
      {/* Floating Live Chat Launcher above Bottom Dock */}
      {!open && (
        <motion.button
          type="button"
          data-no-morph="true"
          initial={{ scale: 0.8, opacity: 0, y: 14 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          whileHover={{ scale: 1.07, y: -2 }}
          whileTap={{ scale: 0.93 }}
          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
          onClick={() => onOpenChange(true)}
          aria-label="Open Live Support Chat"
          className="fixed bottom-[94px] right-3.5 z-[120] flex h-13 items-center gap-2 rounded-2xl border-2 border-white border-b-[4px] border-b-[#045F36] bg-gradient-to-r from-[#00A859] via-[#0B66B8] to-[#0B409C] px-3.5 text-white shadow-[0_14px_30px_-8px_rgba(11,64,156,0.65)] sm:bottom-6 sm:right-6"
        >
          <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-white/18">
            <Headphones className="h-4.5 w-4.5 text-amber-200" />
            <motion.span
              animate={connected ? { scale: [1, 1.35, 1] } : {}}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#0B66B8] ${
                connected ? 'bg-emerald-300' : 'bg-amber-300'
              }`}
            />
          </div>
          <span className="hidden text-xs font-extrabold tracking-tight sm:inline">Live Chat</span>
          {unreadCount > 0 && (
            <motion.span
              initial={{ scale: 0.4 }}
              animate={{ scale: [1, 1.16, 1] }}
              transition={{ duration: 1.4, repeat: Infinity }}
              className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1.5 tabular-nums text-[10px] font-extrabold text-white ring-2 ring-white"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </motion.span>
          )}
        </motion.button>
      )}

      {/* Portaled Live Chat Sheet (Lifts with visualViewport when mobile keyboard opens) */}
      <AnimatePresence>
        {open && (
          <div
            style={
              viewportBox
                ? {
                    top: `${viewportBox.top}px`,
                    height: `${viewportBox.height}px`,
                    left: 0,
                    right: 0,
                  }
                : undefined
            }
            className={`fixed z-[170] flex items-end justify-center p-1.5 sm:items-center sm:p-4 ${
              viewportBox ? '' : 'inset-0'
            }`}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => onOpenChange(false)}
              className="fixed inset-0 bg-[#0A1F44]/64"
            />
            <motion.div
              initial={{ opacity: 0, y: 30, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 flex h-full max-h-[660px] w-full max-w-md flex-col overflow-hidden rounded-[1.75rem] border-2 border-white bg-white shadow-[0_28px_70px_-18px_rgba(10,31,68,0.5)] sm:h-[min(86vh,660px)] sm:rounded-[2rem]"
            >
              {/* Animated Header */}
              <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-[#062458] via-[#0B409C] to-[#007A43] px-4 py-3 text-white">
                <div className="hoor-heritage-bar absolute inset-x-0 top-0 h-1" />
                <motion.div
                  aria-hidden="true"
                  animate={{ x: ['-120%', '220%'] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut', repeatDelay: 2.5 }}
                  className="pointer-events-none absolute inset-y-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent"
                />
                <div className="relative flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon3DHeadset size={38} className="!rounded-xl !border-amber-200/80 shadow" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="truncate text-sm font-extrabold text-white">
                          {settings.site_name} Live Support
                        </h2>
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-100">
                        <motion.span
                          animate={connected ? { scale: [1, 1.4, 1], opacity: [1, 0.65, 1] } : {}}
                          transition={{ duration: 1.6, repeat: Infinity }}
                          className={`h-2 w-2 rounded-full ${
                            connected ? 'bg-emerald-300' : 'bg-amber-300'
                          }`}
                        />
                        <span>
                          {connected ? 'Live connected · Hold msg to react' : 'Reconnecting…'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <motion.button
                      type="button"
                      data-no-morph="true"
                      whileTap={{ scale: 0.9 }}
                      onClick={handleToggleMute}
                      aria-label={muted ? 'Unmute chat sounds' : 'Mute chat sounds'}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white transition hover:bg-white/25"
                    >
                      {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    </motion.button>
                    <motion.button
                      type="button"
                      data-no-morph="true"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => onOpenChange(false)}
                      aria-label="Close live chat"
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white transition hover:bg-white/25"
                    >
                      <X className="h-4 w-4" />
                    </motion.button>
                  </div>
                </div>
              </div>

              {/* Scrollable Messages Stream */}
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain bg-gradient-to-b from-[#F4F9FF] to-[#EEF6FA] px-3.5 py-3.5">
                {loading ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-12 text-xs font-bold text-[#546E94]">
                    <Loader2 className="h-5 w-5 animate-spin text-[#0B409C]" />
                    <span>Loading conversation…</span>
                  </div>
                ) : messages.length === 0 ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.92, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                    className="mx-auto my-5 max-w-xs rounded-2xl border border-[#0B409C]/12 bg-white p-4 text-center shadow-sm"
                  >
                    <MessageCircle className="mx-auto mb-2 h-8 w-8 text-[#00A859]" />
                    <p className="text-sm font-extrabold text-[#0A1F44]">
                      Assalam-o-Alaikum, {user.full_name}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#546E94]">
                      Send a message or photo below to chat with {settings.site_name} Support Admin.
                    </p>
                    <p className="mt-1.5 text-[11px] font-bold text-[#0B409C]">
                      Tip: Hold any message to react, copy or share!
                    </p>
                  </motion.div>
                ) : (
                  messages.map((m) => (
                    <ChatMessageBubble
                      key={m.id}
                      message={m}
                      isMine={m.sender_role === 'user'}
                      senderLabel={m.sender_role === 'admin' ? 'Admin Support' : undefined}
                      currentActorId={user.id}
                      variant="user"
                      onReact={handleReact}
                      notify={notify}
                    />
                  ))
                )}

                <AnimatePresence>
                  {adminTyping && <TypingDotsBubble label="Admin is typing" tone="royal" />}
                </AnimatePresence>

                <div ref={listEndRef} />
              </div>

              {/* Chat Blocked Banner OR Photo Preview + Message Composer (Pinned above keyboard) */}
              {chatBlocked ? (
                <div className="shrink-0 border-t border-rose-200 bg-rose-50 px-4 py-3 text-center">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-700">
                    <Ban className="h-4 w-4 shrink-0" />
                    <span>Live chat blocked by Administrator</span>
                  </div>
                  <p className="mt-0.5 text-[11px] font-medium text-rose-600" dir="rtl">
                    ایڈمن کی طرف سے آپ کی لائیو چیٹ بند کر دی گئی ہے۔
                  </p>
                </div>
              ) : (
                <div className="shrink-0 border-t border-[#0B409C]/10 bg-white">
                  <AnimatePresence>
                    {pendingPreviewUrl && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden border-b border-[#0B409C]/10 bg-[#F4F8FF] px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#0B409C]/20 bg-white shadow-xs">
                            <img
                              src={pendingPreviewUrl}
                              alt="Selected photo"
                              className="h-full w-full object-cover"
                            />
                            {uploadingPhoto && (
                              <div className="absolute inset-0 flex items-center justify-center bg-[#0A1F44]/60">
                                <Loader2 className="h-4 w-4 animate-spin text-white" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-extrabold text-[#0A1F44]">
                              {uploadingPhoto ? 'Uploading photo…' : 'Photo ready to send'}
                            </p>
                            <p className="text-[11px] font-medium text-[#546E94]">
                              Add a caption or tap Send
                            </p>
                          </div>
                          <button
                            type="button"
                            data-no-morph="true"
                            onClick={clearPendingPhoto}
                            aria-label="Remove attached photo"
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-100 text-rose-600 hover:bg-rose-200"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <form
                    onSubmit={(e) => void handleSend(e)}
                    className="flex items-center gap-2 p-2.5 sm:p-3"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handlePickPhoto(e)}
                      className="hidden"
                    />
                    <motion.button
                      type="button"
                      data-no-morph="true"
                      whileTap={{ scale: 0.9 }}
                      disabled={uploadingPhoto || sending}
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Attach photo"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#0B409C]/15 bg-[#F2F7FF] text-[#0B409C] transition hover:bg-[#E4EEFF] disabled:opacity-50"
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="h-4.5 w-4.5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-5 w-5" />
                      )}
                    </motion.button>

                    <input
                      ref={inputRef}
                      type="text"
                      value={draft}
                      maxLength={1500}
                      onFocus={() => {
                        window.setTimeout(() => scrollToBottom(true), 120);
                      }}
                      onChange={(e) => {
                        setDraft(e.target.value);
                        sendTyping(Boolean(e.target.value.trim()));
                      }}
                      placeholder="Write message or photo caption…"
                      className="hoor-input h-11 min-w-0 flex-1 rounded-xl px-3.5 text-sm font-medium"
                    />

                    <motion.button
                      type="submit"
                      data-no-morph="true"
                      whileTap={{ scale: 0.88 }}
                      disabled={!canSend}
                      aria-label="Send message"
                      className="hoor-btn-emerald flex h-11 w-11 shrink-0 items-center justify-center rounded-xl disabled:opacity-50"
                    >
                      {sending ? (
                        <Loader2 className="h-4.5 w-4.5 animate-spin" />
                      ) : (
                        <Send className="h-4.5 w-4.5" />
                      )}
                    </motion.button>
                  </form>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>,
    document.body,
  );
}
