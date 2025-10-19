// User Types
export interface User {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  createdAt?: number;
}

// Friend Types
export interface Friend {
  id: string;
  userId: string;
  friendId: string;
  friendEmail: string;
  friendDisplayName: string | null;
  friendPhotoURL: string | null;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
}

// Friend Request Types
export interface FriendRequest {
  id: string;
  fromUserId: string;
  fromUserEmail: string;
  fromUserDisplayName: string | null;
  fromUserPhotoURL: string | null;
  toUserId: string;
  toUserEmail: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
}

// Online Status Types
export interface OnlineStatus {
  online: boolean;
  lastSeen: number;
  displayName: string | null;
  inGame?: boolean;
  roomId?: string;
}

export type OnlineStatusMap = Record<string, OnlineStatus>;

// Game Challenge Types
export interface GameChallenge {
  id: string;
  fromUserId: string;
  fromUserEmail: string;
  fromUserDisplayName: string | null;
  fromUserPhotoURL: string | null;
  toUserId: string;
  toUserEmail: string;
  roomId: string;
  status: 'pending' | 'accepted' | 'rejected' | 'expired' | 'declined';
  createdAt: number;
  expiresAt: number; // Auto-expire after 30 seconds
  cooldownUntil: number; // Challenger cannot send new challenges until this time
  acceptedAt?: number; // Timestamp when challenge was accepted (for countdown sync)
}
