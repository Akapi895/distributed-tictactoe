import { WebSocket } from 'ws';
import type { ServerMessage } from '../types/websocket';
import type { RateLimitInfo } from './types';
import { MAX_MESSAGES_PER_WINDOW, MAX_VIOLATIONS, RATE_LIMIT_WINDOW } from './config';

// ============================================
// Rate Limiting
// ============================================

const rateLimits = new Map<WebSocket, RateLimitInfo>();

export function checkRateLimit(client: WebSocket): boolean {
  const now = Date.now();
  let limitInfo = rateLimits.get(client);
  
  if (!limitInfo) {
    limitInfo = {
      messageCount: 0,
      lastReset: now,
      violations: 0
    };
    rateLimits.set(client, limitInfo);
  }
  
  // Reset window if expired
  if (now - limitInfo.lastReset > RATE_LIMIT_WINDOW) {
    limitInfo.messageCount = 0;
    limitInfo.lastReset = now;
  }
  
  // Check if exceeded limit
  if (limitInfo.messageCount >= MAX_MESSAGES_PER_WINDOW) {
    limitInfo.violations++;
    console.warn(`⚠️ Rate limit exceeded. Violations: ${limitInfo.violations}`);
    
    // Ban if too many violations
    if (limitInfo.violations >= MAX_VIOLATIONS) {
      console.error(`🚫 Client banned due to excessive rate limit violations`);
      return false;
    }
    
    return false;
  }
  
  limitInfo.messageCount++;
  return true;
}

export function sendToClient(client: WebSocket, message: ServerMessage): void {
  if (client.readyState === WebSocket.OPEN) {
    client.send(JSON.stringify(message));
  }
}

export function cleanupRateLimit(client: WebSocket): void {
  rateLimits.delete(client);
}
