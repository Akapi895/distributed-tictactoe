// ============================================
// Utility Functions
// ============================================

export function generateSessionId(): string {
  return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

export function generateRoomId(): string {
  return `room_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

export function validateChatMessage(message: string): { valid: boolean; error?: string } {
  if (!message || typeof message !== 'string') {
    return { valid: false, error: 'Message must be a non-empty string' };
  }
  
  const trimmed = message.trim();
  if (trimmed.length === 0) {
    return { valid: false, error: 'Message cannot be empty' };
  }
  
  if (trimmed.length > 200) {
    return { valid: false, error: 'Message too long (max 200 characters)' };
  }
  
  // Basic XSS prevention
  if (/<script|javascript:|on\w+=/i.test(message)) {
    return { valid: false, error: 'Invalid message content' };
  }
  
  return { valid: true };
}
