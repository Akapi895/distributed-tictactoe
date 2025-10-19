// ============================================
// Server Configuration Constants
// ============================================

export const PORT = 8080;
export const SESSION_TIMEOUT = 5 * 60 * 1000; // 5 minutes
export const RATE_LIMIT_WINDOW = 1000; // 1 second
export const MAX_MESSAGES_PER_WINDOW = 10; // Max 10 messages/sec
export const MAX_VIOLATIONS = 3; // Ban after 3 violations
export const MAX_CHAT_LENGTH = 200; // Max chat message length
export const CLEANUP_INTERVAL = 60 * 1000; // 60 seconds
export const ROOM_CLEANUP_INTERVAL = 5 * 60 * 1000; // 5 minutes
export const ROOM_TIMEOUT = 10 * 60 * 1000; // 10 minutes
