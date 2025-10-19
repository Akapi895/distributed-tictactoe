import { ref, set, onValue, off, onDisconnect, get } from 'firebase/database';
import { rtdb } from './config';
import type { OnlineStatus, OnlineStatusMap } from '../types/auth';

// ============================================
// Online Status Operations (Realtime Database)
// ============================================

/**
 * Set user online status
 */
export const setUserOnline = async (
  userId: string,
  displayName: string | null
): Promise<void> => {
  try {
    const statusRef = ref(rtdb, `status/${userId}`);
    
    const status: OnlineStatus = {
      online: true,
      lastSeen: Date.now(),
      displayName,
      inGame: false,
    };
    
    // Set online
    await set(statusRef, status);
    
    // Set offline on disconnect
    const offlineStatus: OnlineStatus = {
      online: false,
      lastSeen: Date.now(),
      displayName,
      inGame: false,
    };
    
    onDisconnect(statusRef).set(offlineStatus);
  } catch (error) {
    console.error('Failed to set online status:', error);
    throw error;
  }
};

/**
 * Set user offline status
 */
export const setUserOffline = async (userId: string): Promise<void> => {
  try {
    const statusRef = ref(rtdb, `status/${userId}`);
    const snapshot = await get(statusRef);
    
    if (snapshot.exists()) {
      const currentStatus = snapshot.val();
      await set(statusRef, {
        ...currentStatus,
        online: false,
        lastSeen: Date.now(),
        inGame: false,
      });
    }
  } catch (error) {
    console.error('Failed to set offline status:', error);
    throw error;
  }
};

/**
 * Update user in-game status
 */
export const setUserInGame = async (
  userId: string,
  inGame: boolean,
  roomId?: string
): Promise<void> => {
  try {
    const statusRef = ref(rtdb, `status/${userId}`);
    const snapshot = await get(statusRef);
    
    if (snapshot.exists()) {
      const currentStatus = snapshot.val();
      await set(statusRef, {
        ...currentStatus,
        inGame,
        roomId: inGame ? roomId : null,
        lastSeen: Date.now(),
      });
    }
  } catch (error) {
    console.error('Failed to update in-game status:', error);
    throw error;
  }
};

/**
 * Listen to user online status
 */
export const listenToUserStatus = (
  userId: string,
  callback: (status: OnlineStatus | null) => void
): (() => void) => {
  const statusRef = ref(rtdb, `status/${userId}`);
  
  const listener = onValue(statusRef, (snapshot) => {
    if (snapshot.exists()) {
      callback(snapshot.val() as OnlineStatus);
    } else {
      callback(null);
    }
  });
  
  // Return unsubscribe function
  return () => off(statusRef, 'value', listener);
};

/**
 * Listen to multiple users' online status
 */
export const listenToUsersStatus = (
  userIds: string[],
  callback: (statusMap: OnlineStatusMap) => void
): (() => void) => {
  const listeners: (() => void)[] = [];
  const statusMap: OnlineStatusMap = {};
  
  userIds.forEach((userId) => {
    const unsubscribe = listenToUserStatus(userId, (status) => {
      if (status) {
        statusMap[userId] = status;
      } else {
        delete statusMap[userId];
      }
      callback({ ...statusMap });
    });
    
    listeners.push(unsubscribe);
  });
  
  // Return function to unsubscribe all
  return () => {
    listeners.forEach(unsubscribe => unsubscribe());
  };
};

/**
 * Get user status (one-time read)
 */
export const getUserStatus = async (userId: string): Promise<OnlineStatus | null> => {
  try {
    const statusRef = ref(rtdb, `status/${userId}`);
    const snapshot = await get(statusRef);
    
    if (snapshot.exists()) {
      return snapshot.val() as OnlineStatus;
    }
    return null;
  } catch (error) {
    console.error('Failed to get user status:', error);
    return null;
  }
};

/**
 * Get all online users
 */
export const listenToAllOnlineUsers = (
  callback: (users: OnlineStatusMap) => void
): (() => void) => {
  const statusRef = ref(rtdb, 'status');
  
  const listener = onValue(statusRef, (snapshot) => {
    if (snapshot.exists()) {
      const allStatus = snapshot.val() as OnlineStatusMap;
      
      // Filter only online users
      const onlineUsers: OnlineStatusMap = {};
      Object.entries(allStatus).forEach(([uid, status]) => {
        if (status.online) {
          onlineUsers[uid] = status;
        }
      });
      
      callback(onlineUsers);
    } else {
      callback({});
    }
  });
  
  return () => off(statusRef, 'value', listener);
};
