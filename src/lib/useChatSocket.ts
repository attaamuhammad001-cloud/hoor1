import { useEffect, useRef, useState } from 'react';
import { getAuthToken } from './api';
import type { ChatMessage } from '../types';

export type ChatWsEvent =
  | { type: 'chat:connected'; userId: number; isAdmin: boolean; is_chat_blocked?: boolean }
  | { type: 'chat:message'; message: ChatMessage }
  | { type: 'chat:reaction'; messageId: number; conversation_user_id: number; reactions: Record<string, number[]> }
  | { type: 'chat:read'; conversation_user_id: number; reader_role: 'user' | 'admin' }
  | { type: 'chat:statuses_updated' }
  | { type: 'chat:status'; userId: number; is_chat_blocked?: boolean; is_banned?: boolean }
  | { type: 'chat:presence'; userId: number; online: boolean }
  | { type: 'chat:typing'; userId?: number; sender_role: 'user' | 'admin'; typing: boolean }
  | { type: 'chat:threads_dirty' }
  | { type: 'chat:pong'; ts?: number };

export function useChatSocket({
  enabled,
  identityKey,
  onEvent,
}: {
  enabled: boolean;
  identityKey: string;
  onEvent: (event: ChatWsEvent) => void;
}) {
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      setConnected(false);
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = getAuthToken();
      const qs = token ? `?token=${encodeURIComponent(token)}` : '';
      const url = `${proto}//${window.location.host}/ws${qs}`;

      try {
        const ws = new WebSocket(url);
        wsRef.current = ws;

        ws.onopen = () => {
          if (cancelled) {
            ws.close();
            return;
          }
          attempt = 0;
          setConnected(true);
          pingTimer = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'chat:ping' }));
            }
          }, 22000);
        };

        ws.onmessage = (evt) => {
          try {
            const parsed = JSON.parse(String(evt.data || '{}')) as ChatWsEvent;
            if (parsed && parsed.type) {
              onEventRef.current(parsed);
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onclose = () => {
          setConnected(false);
          if (pingTimer !== null) {
            window.clearInterval(pingTimer);
            pingTimer = null;
          }
          if (wsRef.current === ws) {
            wsRef.current = null;
          }
          if (!cancelled) {
            attempt += 1;
            const delay = Math.min(8000, 1000 * Math.pow(1.4, attempt));
            reconnectTimer = window.setTimeout(connect, delay);
          }
        };

        ws.onerror = () => {
          // let onclose handle reconnect
        };
      } catch {
        attempt += 1;
        reconnectTimer = window.setTimeout(connect, Math.min(8000, 1500 * attempt));
      }
    };

    connect();

    return () => {
      cancelled = true;
      setConnected(false);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (pingTimer !== null) window.clearInterval(pingTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [enabled, identityKey]);

  const sendTyping = (typing: boolean, targetUserId?: number) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chat:typing', typing, targetUserId }));
    }
  };

  return { connected, sendTyping };
}
