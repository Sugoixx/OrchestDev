/**
 * WebSocket Service - Real-time updates with Socket.IO
 * 
 * Provides:
 * - Real-time collection updates broadcast
 * - Room-based subscriptions (per collection)
 * - Authentication via cookies
 */

import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import cookie from 'cookie';
import jwt from 'jsonwebtoken';
import { env, logger } from '../../config';

let io: Server | null = null;

// ═══════════════════════════════════════════════════════════════
// ACTIVE CONNECTION TRACKING
// ═══════════════════════════════════════════════════════════════

export interface ActiveConnection {
  socket_id: string;
  user_id: string;
  role: string;
  connected_at: Date;
  last_activity: Date;
  rooms: string[];
  transport: string;
  ip: string;
  user_agent: string;
}

/** Map<socket_id, ActiveConnection> */
const activeConnections = new Map<string, ActiveConnection>();

/** Map<user_id, Set<socket_id>> — quick lookup by user */
const userSockets = new Map<string, Set<string>>();

// Types for events
export type CollectionName = 
  | 'children' 
  | 'users' 
  | 'attendances' 
  | 'notifications' 
  | 'inscriptions' 
  | 'child_schedules'
  | 'staff_schedules'
  | 'messages'
  | 'daily_logs'
  | 'child_contracts'
  | 'parent_financial_info'
  | 'invoices'
  | 'photos'
  | 'recruitment_offers'
  | 'recruitment_candidates'
  | 'recruitment_contracts'
  | 'recruitment_templates'
  | 'recruitment_payrolls'
  | 'staff_documents';

export interface CollectionUpdateEvent {
  collection: CollectionName;
  action: 'create' | 'update' | 'delete';
  documentId?: string;
  data?: any;
  timestamp: string;
}

/**
 * Initialize WebSocket server ... to be called from app.ts after HTTP server is created
 */
export function initWebSocket(httpServer: HttpServer): Server {
  // Build CORS origin list, include *.lvh.me for local SaaS dev
  const configuredOrigins = env.CORS_ORIGINS[0] === '*' ? '*' : env.CORS_ORIGINS;

  // Convert wildcard patterns like "https://*.example.com" to regex matchers
  const wsWildcardPatterns: RegExp[] = [];
  if (configuredOrigins !== '*') {
    for (const o of configuredOrigins as string[]) {
      if (o.includes('*')) {
        const escaped = o.replace(/[-\/\\^$+?.()|[\]{}]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+');
        wsWildcardPatterns.push(new RegExp(`^${escaped}$`));
      }
    }
  }

  const wsOrigin = configuredOrigins === '*'
    ? '*'
    : (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
        if (!origin) return callback(null, true);
        if ((configuredOrigins as string[]).includes(origin)) return callback(null, true);
        if (wsWildcardPatterns.some(p => p.test(origin))) return callback(null, true);
        // Allow any *.lespetitsmarmailles.fr subdomain (SaaS tenants + admin)
        if (/^https:\/\/[a-z0-9-]+\.lespetitsmarmailles\.fr$/.test(origin)) return callback(null, true);
        if (/^https?:\/\/[a-z0-9-]+\.lvh\.me(:\d+)?$/.test(origin)) return callback(null, true);
        callback(null, false);
      };

  io = new Server(httpServer, {
    cors: {
      origin: wsOrigin as any,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  });

  // Authentication middleware
  io.use((socket, next) => {
    try {
      const cookies = cookie.parse(socket.handshake.headers.cookie || '');
      const token = cookies.session_token;

      if (!token) {
        logger.warn('WebSocket: No session token found');
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, env.JWT_SECRET) as { user_id: string; role?: string };
      socket.data.userId = decoded.user_id;
      socket.data.role = decoded.role;
      next();
    } catch (err) {
      logger.warn('WebSocket: Invalid token', err);
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId = socket.data.userId;
    const role = socket.data.role || 'unknown';
    logger.info(`🔌 WebSocket client connected: ${socket.id} (user: ${userId})`);

    // Track active connection
    const conn: ActiveConnection = {
      socket_id: socket.id,
      user_id: userId,
      role,
      connected_at: new Date(),
      last_activity: new Date(),
      rooms: [],
      transport: socket.conn?.transport?.name || 'unknown',
      ip: socket.handshake.address || '',
      user_agent: socket.handshake.headers['user-agent'] || '',
    };
    activeConnections.set(socket.id, conn);

    if (!userSockets.has(userId)) {
      userSockets.set(userId, new Set());
    }
    userSockets.get(userId)!.add(socket.id);

    // Join user-specific room
    socket.join(`user:${userId}`);

    // Subscribe to collection updates
    socket.on('subscribe', (collections: CollectionName[]) => {
      collections.forEach(collection => {
        socket.join(`collection:${collection}`);
        const c = activeConnections.get(socket.id);
        if (c) {
          c.rooms.push(`collection:${collection}`);
          c.last_activity = new Date();
        }
        logger.debug(`Socket ${socket.id} subscribed to ${collection}`);
      });
    });

    // Unsubscribe from collection updates
    socket.on('unsubscribe', (collections: CollectionName[]) => {
      collections.forEach(collection => {
        socket.leave(`collection:${collection}`);
        const c = activeConnections.get(socket.id);
        if (c) {
          c.rooms = c.rooms.filter(r => r !== `collection:${collection}`);
          c.last_activity = new Date();
        }
        logger.debug(`Socket ${socket.id} unsubscribed from ${collection}`);
      });
    });

    // Request sync (client asks for latest hashes)
    socket.on('request_sync', async () => {
      // Client can request a sync check
      socket.emit('sync_check', { timestamp: new Date().toISOString() });
    });

    socket.on('disconnect', () => {
      logger.info(`🔌 WebSocket client disconnected: ${socket.id}`);

      // Remove from tracking
      const c = activeConnections.get(socket.id);
      if (c) {
        activeConnections.delete(socket.id);
        const userSet = userSockets.get(c.user_id);
        if (userSet) {
          userSet.delete(socket.id);
          if (userSet.size === 0) userSockets.delete(c.user_id);
        }
      }
    });
  });

  logger.info('🔌 WebSocket server initialized');
  return io;
}

/**
 * Get the WebSocket server instance
 */
export function getIO(): Server | null {
  return io;
}

/**
 * Broadcast a collection update to all subscribed clients
 * 
 * OPTIMIZED: Removed redundant global broadcast (io.emit) which caused
 * double message traffic. Now only broadcasts to subscribed clients.
 * Use globalSync option only when critical updates need to reach all clients.
 */
export function broadcastCollectionUpdate(
  collection: CollectionName,
  action: 'create' | 'update' | 'delete',
  documentId?: string,
  data?: any,
  options?: {
    globalSync?: boolean; // Only broadcast globally when needed
  }
): void {
  if (!io) {
    logger.warn('WebSocket: Server not initialized');
    return;
  }

  const event: CollectionUpdateEvent = {
    collection,
    action,
    documentId,
    data,
    timestamp: new Date().toISOString(),
  };

  // Broadcast to subscribed clients only (room-targeted)
  io.to(`collection:${collection}`).emit('collection_updated', event);
  
  // Optional global sync (only for critical updates, disabled by default)
  // This was causing 2x message traffic before optimization
  if (options?.globalSync) {
    io.emit('sync_available', { 
      collection, 
      timestamp: event.timestamp 
    });
  }

  logger.debug(`📡 Broadcast: ${collection} ${action} ${documentId || ''}`);
}

/**
 * Send a notification to a specific user
 */
export function sendToUser(userId: string, event: string, data: any): void {
  if (!io) return;
  io.to(`user:${userId}`).emit(event, data);
}

/**
 * Send a notification to multiple users
 */
export function sendToUsers(userIds: string[], event: string, data: any): void {
  if (!io) return;
  userIds.forEach(userId => {
    io!.to(`user:${userId}`).emit(event, data);
  });
}

/**
 * Broadcast to all connected clients
 */
export function broadcastToAll(event: string, data: any): void {
  if (!io) return;
  io.emit(event, data);
}

// ═══════════════════════════════════════════════════════════════
// CONNECTION STATS — exposed for admin dashboard
// ═══════════════════════════════════════════════════════════════

export interface ConnectionStats {
  total_connections: number;
  unique_users: number;
  connections_by_role: Record<string, number>;
  users_with_multiple_sockets: number;
  connections: ActiveConnection[];
  per_user: Array<{
    user_id: string;
    roles: string[];
    socket_count: number;
    connected_since: Date;
    last_activity: Date;
    transports: string[];
    ips: string[];
  }>;
}

export function getActiveConnections(): ConnectionStats {
  const connections = Array.from(activeConnections.values());
  const roleCount: Record<string, number> = {};
  connections.forEach(c => {
    roleCount[c.role] = (roleCount[c.role] || 0) + 1;
  });

  const perUser: ConnectionStats['per_user'] = [];
  for (const [uid, socketIds] of userSockets) {
    const userConns = Array.from(socketIds)
      .map(sid => activeConnections.get(sid))
      .filter(Boolean) as ActiveConnection[];
    if (userConns.length === 0) continue;
    perUser.push({
      user_id: uid,
      roles: [...new Set(userConns.map(c => c.role))],
      socket_count: userConns.length,
      connected_since: new Date(Math.min(...userConns.map(c => c.connected_at.getTime()))),
      last_activity: new Date(Math.max(...userConns.map(c => c.last_activity.getTime()))),
      transports: [...new Set(userConns.map(c => c.transport))],
      ips: [...new Set(userConns.map(c => c.ip).filter(Boolean))],
    });
  }

  return {
    total_connections: connections.length,
    unique_users: userSockets.size,
    connections_by_role: roleCount,
    users_with_multiple_sockets: perUser.filter(u => u.socket_count > 1).length,
    connections,
    per_user: perUser.sort((a, b) => b.socket_count - a.socket_count),
  };
}

/**
 * Get socket count for a specific user
 */
export function getUserSocketCount(userId: string): number {
  return userSockets.get(userId)?.size || 0;
}

/**
 * Close WebSocket server
 */
export function closeWebSocket(): void {
  if (io) {
    io.close();
    io = null;
    activeConnections.clear();
    userSockets.clear();
    logger.info('🔌 WebSocket server closed');
  }
}

export default {
  initWebSocket,
  getIO,
  closeWebSocket,
  broadcastCollectionUpdate,
  sendToUser,
  sendToUsers,
  broadcastToAll,
  getActiveConnections,
  getUserSocketCount,
};
