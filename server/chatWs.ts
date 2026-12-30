import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { getDb, toSqlDate } from './db';
import { hashToken, SESSION_COOKIE_NAME } from './security';

export interface ChatReplyPreviewDto {
  id: number;
  sender_role: 'user' | 'admin';
  message: string;
  image_url: string | null;
}

export interface ChatStatusReplyPreviewDto {
  id: number;
  media_type: 'image' | 'text';
  image_url: string | null;
  caption: string;
  bg_color: string | null;
}

export interface ChatMessageDto {
  id: number;
  conversation_user_id: number;
  sender_id: number;
  sender_role: 'user' | 'admin';
  message: string;
  image_url: string | null;
  reactions: Record<string, number[]>;
  reply_to_id: number | null;
  reply_to?: ChatReplyPreviewDto | null;
  reply_status_id?: number | null;
  reply_status?: ChatStatusReplyPreviewDto | null;
  is_read_by_admin: boolean;
  is_read_by_user: boolean;
  created_at: string;
}

interface AuthedSocket extends WebSocket {
  userId?: number;
  realUserId?: number;
  isAdmin?: boolean;
  isImpersonating?: boolean;
  isAlive?: boolean;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function extractWsToken(req: IncomingMessage): string | null {
  try {
    const parsed = new URL(req.url || '/', 'http://localhost');
    const qToken = parsed.searchParams.get('token')?.trim();
    if (qToken) return qToken;
  } catch {
    // ignore URL parse failure
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  return cookieToken && cookieToken.trim() ? cookieToken.trim() : null;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function createChatHub(httpServer: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });
  const userSockets = new Map<number, Set<AuthedSocket>>();
  const adminSockets = new Set<AuthedSocket>();

  const removeSocket = (ws: AuthedSocket) => {
    if (ws.userId) {
      const set = userSockets.get(ws.userId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          userSockets.delete(ws.userId);
        }
      }
    }
    adminSockets.delete(ws);
  };

  const broadcastPresence = (userId: number, online: boolean) => {
    for (const adminWs of adminSockets) {
      sendJson(adminWs, { type: 'chat:presence', userId, online });
    }
  };

  const heartbeatTimer = setInterval(() => {
    for (const client of wss.clients) {
      const ws = client as AuthedSocket;
      if (ws.isAlive === false) {
        removeSocket(ws);
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {
        // ignore
      }
    }
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeatTimer);
  });

  httpServer.on('upgrade', (req, socket, head) => {
    let pathname = '/';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      return;
    }
    if (pathname !== '/ws') return;

    void (async () => {
      try {
        const token = extractWsToken(req);
        if (!token) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }

        const db = getDb();
        const tokenHash = hashToken(token);
        const nowStr = toSqlDate();
        const session = await db.queryOne<Record<string, any>>(
          'SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?',
          [tokenHash, nowStr],
        );
        if (!session) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }

        const userRow = await db.queryOne<Record<string, any>>(
          'SELECT id, role, is_banned, is_chat_blocked FROM users WHERE id = ?',
          [session.user_id],
        );
        if (!userRow) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }

        let realRole = userRow.role;
        let realUserId = Number(userRow.id);
        const isImpersonating = Boolean(session.admin_actor_id);
        if (session.admin_actor_id) {
          const adminRow = await db.queryOne<Record<string, any>>(
            'SELECT id, role FROM users WHERE id = ?',
            [session.admin_actor_id],
          );
          if (adminRow) {
            realRole = adminRow.role;
            realUserId = Number(adminRow.id);
          }
        }

        if (Boolean(Number(userRow.is_banned || 0)) && !(isImpersonating && realRole === 'admin')) {
          socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
          socket.destroy();
          return;
        }

        wss.handleUpgrade(req, socket, head, (rawWs) => {
          const ws = rawWs as AuthedSocket;
          ws.userId = Number(userRow.id);
          ws.realUserId = realUserId;
          ws.isImpersonating = isImpersonating;
          ws.isAdmin = realRole === 'admin' && !isImpersonating;
          ws.isAlive = true;

          if (!userSockets.has(ws.userId)) {
            userSockets.set(ws.userId, new Set());
          }
          userSockets.get(ws.userId)!.add(ws);

          if (ws.isAdmin) {
            adminSockets.add(ws);
          } else {
            broadcastPresence(ws.userId, true);
          }

          sendJson(ws, {
            type: 'chat:connected',
            userId: ws.userId,
            isAdmin: ws.isAdmin,
            is_chat_blocked: Boolean(Number(userRow.is_chat_blocked || 0)),
          });

          ws.on('pong', () => {
            ws.isAlive = true;
          });

          ws.on('message', (raw) => {
            try {
              const data = JSON.parse(String(raw || '{}'));
              if (data?.type === 'chat:ping') {
                sendJson(ws, { type: 'chat:pong', ts: Date.now() });
                return;
              }
              if (data?.type === 'chat:typing') {
                const typing = Boolean(data.typing);
                if (ws.isAdmin && Number(data.targetUserId) > 0) {
                  const targets = userSockets.get(Number(data.targetUserId));
                  if (targets) {
                    for (const t of targets) {
                      sendJson(t, { type: 'chat:typing', sender_role: 'admin', typing });
                    }
                  }
                } else if (ws.userId) {
                  for (const adminWs of adminSockets) {
                    sendJson(adminWs, {
                      type: 'chat:typing',
                      userId: ws.userId,
                      sender_role: 'user',
                      typing,
                    });
                  }
                }
              }
            } catch {
              // ignore malformed packets
            }
          });

          ws.on('close', () => {
            const uid = ws.userId;
            const wasAdmin = ws.isAdmin;
            removeSocket(ws);
            if (uid && !wasAdmin && !userSockets.has(uid)) {
              broadcastPresence(uid, false);
            }
          });

          ws.on('error', () => {
            removeSocket(ws);
          });
        });
      } catch {
        socket.destroy();
      }
    })();
  });

  return {
    isUserOnline(userId: number): boolean {
      const set = userSockets.get(userId);
      return Boolean(set && set.size > 0);
    },

    getOnlineUserIds(): number[] {
      return Array.from(userSockets.keys());
    },

    broadcastChatMessage(message: ChatMessageDto) {
      const targets = userSockets.get(message.conversation_user_id);
      if (targets) {
        for (const ws of targets) {
          sendJson(ws, { type: 'chat:message', message });
        }
      }
      for (const adminWs of adminSockets) {
        sendJson(adminWs, { type: 'chat:message', message });
      }
    },

    broadcastChatStatus(
      userId: number,
      status: { is_chat_blocked?: boolean; is_banned?: boolean },
    ) {
      const targets = userSockets.get(userId);
      if (targets) {
        for (const ws of targets) {
          sendJson(ws, { type: 'chat:status', userId, ...status });
          if (status.is_banned && !ws.isImpersonating) {
            ws.close(4003, 'Banned');
          }
        }
      }
      for (const adminWs of adminSockets) {
        sendJson(adminWs, { type: 'chat:status', userId, ...status });
      }
    },

    broadcastChatReaction(payload: {
      messageId: number;
      conversation_user_id: number;
      reactions: Record<string, number[]>;
    }) {
      const targets = userSockets.get(payload.conversation_user_id);
      if (targets) {
        for (const ws of targets) {
          sendJson(ws, { type: 'chat:reaction', ...payload });
        }
      }
      for (const adminWs of adminSockets) {
        sendJson(adminWs, { type: 'chat:reaction', ...payload });
      }
    },

    broadcastChatRead(payload: { conversation_user_id: number; reader_role: 'user' | 'admin' }) {
      const targets = userSockets.get(payload.conversation_user_id);
      if (targets) {
        for (const ws of targets) {
          sendJson(ws, { type: 'chat:read', ...payload });
        }
      }
      for (const adminWs of adminSockets) {
        sendJson(adminWs, { type: 'chat:read', ...payload });
      }
    },

    broadcastStatusesUpdated() {
      for (const set of userSockets.values()) {
        for (const ws of set) {
          sendJson(ws, { type: 'chat:statuses_updated' });
        }
      }
      for (const adminWs of adminSockets) {
        sendJson(adminWs, { type: 'chat:statuses_updated' });
      }
    },

    broadcastAdminThreadsDirty() {
      for (const adminWs of adminSockets) {
        sendJson(adminWs, { type: 'chat:threads_dirty' });
      }
    },
  };
}
