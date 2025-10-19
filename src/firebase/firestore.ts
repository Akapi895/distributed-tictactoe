import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  setDoc,
} from 'firebase/firestore';
import { db } from './config';
import type { User, Friend, FriendRequest, GameChallenge } from '../types/auth';
import type { GameHistory, MatchmakingEntry } from '../types/game';

// ============================================
// User Operations
// ============================================

/**
 * Create or update user profile in Firestore
 */
export const saveUserProfile = async (user: User): Promise<void> => {
  try {
    console.log('💾 Saving user profile:', {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName
    });
    
    await setDoc(doc(db, 'users', user.uid), {
      email: user.email,
      displayName: user.displayName,
      photoURL: user.photoURL,
      createdAt: user.createdAt || Date.now(),
      updatedAt: Date.now(),
    });
    
    console.log('✅ User profile saved successfully');
  } catch (error) {
    console.error('❌ Failed to save user profile:', error);
    throw error;
  }
};

/**
 * Get user profile by UID
 */
export const getUserProfile = async (uid: string): Promise<User | null> => {
  try {
    const docRef = doc(db, 'users', uid);
    const docSnap = await getDoc(docRef);
    
    if (docSnap.exists()) {
      return { uid, ...docSnap.data() } as User;
    }
    return null;
  } catch (error) {
    console.error('Failed to get user profile:', error);
    return null;
  }
};

/**
 * Search users by email
 */
export const searchUserByEmail = async (email: string): Promise<User | null> => {
  try {
    console.log('🔎 Searching for email in users collection:', email);
    
    const q = query(collection(db, 'users'), where('email', '==', email), limit(1));
    const querySnapshot = await getDocs(q);
    
    console.log('📊 Query results:', {
      empty: querySnapshot.empty,
      size: querySnapshot.size,
      docs: querySnapshot.docs.map(doc => ({ id: doc.id, data: doc.data() }))
    });
    
    if (!querySnapshot.empty) {
      const doc = querySnapshot.docs[0];
      const user = { uid: doc.id, ...doc.data() } as User;
      console.log('✅ User found:', user);
      return user;
    }
    
    console.log('❌ User not found');
    return null;
  } catch (error) {
    console.error('❌ Failed to search user:', error);
    return null;
  }
};

// ============================================
// Friends Operations
// ============================================

/**
 * Send friend request
 */
export const sendFriendRequest = async (
  fromUser: User,
  toUserEmail: string
): Promise<void> => {
  try {
    console.log('🔍 Searching for user with email:', toUserEmail);
    
    // Find target user
    const toUser = await searchUserByEmail(toUserEmail);
    console.log('👤 Found user:', toUser);
    
    if (!toUser) {
      throw new Error('User not found');
    }
    
    if (fromUser.uid === toUser.uid) {
      throw new Error('Cannot add yourself as friend');
    }
    
    console.log('✅ Checking for existing friend request...');
    
    // Check if already friends or request exists (both directions)
    const existingQuery1 = query(
      collection(db, 'friend_requests'),
      where('fromUserId', '==', fromUser.uid),
      where('toUserId', '==', toUser.uid)
    );
    const existing1 = await getDocs(existingQuery1);
    
    if (!existing1.empty) {
      throw new Error('Friend request already sent');
    }
    
    // Check reverse direction
    const existingQuery2 = query(
      collection(db, 'friend_requests'),
      where('fromUserId', '==', toUser.uid),
      where('toUserId', '==', fromUser.uid)
    );
    const existing2 = await getDocs(existingQuery2);
    
    if (!existing2.empty) {
      throw new Error('This user has already sent you a friend request');
    }
    
    console.log('📤 Creating friend request document...');
    
    // Create friend request
    await addDoc(collection(db, 'friend_requests'), {
      fromUserId: fromUser.uid,
      fromUserEmail: fromUser.email,
      fromUserDisplayName: fromUser.displayName,
      fromUserPhotoURL: fromUser.photoURL,
      toUserId: toUser.uid,
      toUserEmail: toUser.email,
      status: 'pending',
      createdAt: Date.now(),
    });
    
    console.log('✅ Friend request sent successfully!');
  } catch (error) {
    console.error('❌ Failed to send friend request:', error);
    throw error;
  }
};

/**
 * Get friend requests (received)
 */
export const getFriendRequests = async (userId: string): Promise<FriendRequest[]> => {
  try {
    // Simplified query - only filter by toUserId and status
    // Remove orderBy to avoid needing composite index
    const q = query(
      collection(db, 'friend_requests'),
      where('toUserId', '==', userId),
      where('status', '==', 'pending')
    );
    
    const querySnapshot = await getDocs(q);
    
    // Sort in memory instead of using orderBy in query
    const requests = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    })) as FriendRequest[];
    
    // Sort by createdAt descending (newest first)
    requests.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    
    console.log('✅ Friend requests loaded:', requests.length);
    return requests;
  } catch (error) {
    console.error('Failed to get friend requests:', error);
    return [];
  }
};

/**
 * Accept friend request
 */
export const acceptFriendRequest = async (requestId: string, request: FriendRequest): Promise<void> => {
  try {
    // Update request status
    await updateDoc(doc(db, 'friend_requests', requestId), {
      status: 'accepted',
      acceptedAt: Date.now(),
    });
    
    // Create bidirectional friendship
    await addDoc(collection(db, 'friends'), {
      userId: request.fromUserId,
      friendId: request.toUserId,
      friendEmail: request.toUserEmail,
      createdAt: Date.now(),
    });
    
    await addDoc(collection(db, 'friends'), {
      userId: request.toUserId,
      friendId: request.fromUserId,
      friendEmail: request.fromUserEmail,
      createdAt: Date.now(),
    });
  } catch (error) {
    console.error('Failed to accept friend request:', error);
    throw error;
  }
};

/**
 * Reject friend request
 */
export const rejectFriendRequest = async (requestId: string): Promise<void> => {
  try {
    await updateDoc(doc(db, 'friend_requests', requestId), {
      status: 'rejected',
      rejectedAt: Date.now(),
    });
  } catch (error) {
    console.error('Failed to reject friend request:', error);
    throw error;
  }
};

/**
 * Get friends list
 */
export const getFriends = async (userId: string): Promise<Friend[]> => {
  try {
    console.log('👥 Loading friends list for userId:', userId);
    
    const q = query(
      collection(db, 'friends'),
      where('userId', '==', userId)
      // Removed orderBy to avoid composite index requirement
      // Will sort in memory instead
    );
    
    const querySnapshot = await getDocs(q);
    console.log('📊 Friends query results:', {
      empty: querySnapshot.empty,
      size: querySnapshot.size,
    });
    
    const friends: Friend[] = [];
    
    for (const docSnap of querySnapshot.docs) {
      const data = docSnap.data();
      const friendProfile = await getUserProfile(data.friendId);
      
      friends.push({
        id: docSnap.id,
        userId: data.userId,
        friendId: data.friendId,
        friendEmail: data.friendEmail,
        friendDisplayName: friendProfile?.displayName || null,
        friendPhotoURL: friendProfile?.photoURL || null,
        status: 'accepted',
        createdAt: data.createdAt,
      });
    }
    
    // Sort in memory instead of using Firestore orderBy
    friends.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    
    console.log('✅ Friends list loaded:', friends.length);
    return friends;
  } catch (error) {
    console.error('❌ Failed to get friends:', error);
    return [];
  }
};

/**
 * Remove friend
 */
export const removeFriend = async (userId: string, friendId: string): Promise<void> => {
  try {
    // Remove both directions
    const q1 = query(
      collection(db, 'friends'),
      where('userId', '==', userId),
      where('friendId', '==', friendId)
    );
    
    const q2 = query(
      collection(db, 'friends'),
      where('userId', '==', friendId),
      where('friendId', '==', userId)
    );
    
    const [snapshot1, snapshot2] = await Promise.all([getDocs(q1), getDocs(q2)]);
    
    const deletePromises = [
      ...snapshot1.docs.map(doc => deleteDoc(doc.ref)),
      ...snapshot2.docs.map(doc => deleteDoc(doc.ref)),
    ];
    
    await Promise.all(deletePromises);
  } catch (error) {
    console.error('Failed to remove friend:', error);
    throw error;
  }
};

// ============================================
// Matchmaking Operations
// ============================================

/**
 * Join matchmaking queue
 */
export const joinMatchmakingQueue = async (user: User): Promise<string> => {
  try {
    const docRef = await addDoc(collection(db, 'matchmaking_queue'), {
      userId: user.uid,
      userEmail: user.email,
      userDisplayName: user.displayName,
      userPhotoURL: user.photoURL,
      joinedAt: Date.now(),
    });
    
    return docRef.id;
  } catch (error) {
    console.error('Failed to join queue:', error);
    throw error;
  }
};

/**
 * Leave matchmaking queue
 */
export const leaveMatchmakingQueue = async (entryId: string): Promise<void> => {
  try {
    await deleteDoc(doc(db, 'matchmaking_queue', entryId));
  } catch (error) {
    console.error('Failed to leave queue:', error);
    throw error;
  }
};

/**
 * Get matchmaking queue
 */
export const getMatchmakingQueue = async (): Promise<MatchmakingEntry[]> => {
  try {
    const q = query(
      collection(db, 'matchmaking_queue'),
      orderBy('joinedAt', 'asc'),
      limit(10)
    );
    
    const querySnapshot = await getDocs(q);
    const now = Date.now();
    const QUEUE_TIMEOUT = 5 * 60 * 1000; // 5 minutes
    const activeEntries: MatchmakingEntry[] = [];
    const expiredIds: string[] = [];
    
    querySnapshot.docs.forEach(doc => {
      const data = doc.data();
      const entry: MatchmakingEntry = {
        id: doc.id,
        ...data,
      } as MatchmakingEntry;
      
      // Check if entry is expired (older than 5 minutes)
      if (now - entry.joinedAt > QUEUE_TIMEOUT) {
        expiredIds.push(doc.id);
      } else {
        activeEntries.push(entry);
      }
    });
    
    // Auto-delete expired entries
    if (expiredIds.length > 0) {
      console.log(`🧹 Cleaning up ${expiredIds.length} expired queue entries`);
      const deletePromises = expiredIds.map(id => 
        deleteDoc(doc(db, 'matchmaking_queue', id))
      );
      await Promise.all(deletePromises);
    }
    
    return activeEntries;
  } catch (error) {
    console.error('Failed to get queue:', error);
    return [];
  }
};

// ============================================
// Game Operations
// ============================================

/**
 * Save game history
 */
export const saveGameHistory = async (game: Omit<GameHistory, 'id'>): Promise<void> => {
  try {
    await addDoc(collection(db, 'games'), game);
  } catch (error) {
    console.error('Failed to save game history:', error);
    throw error;
  }
};

/**
 * Get user's game history
 */
export const getUserGameHistory = async (userId: string, limitCount = 10): Promise<GameHistory[]> => {
  try {
    const q = query(
      collection(db, 'games'),
      where('players', 'array-contains', { uid: userId }),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );
    
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    })) as GameHistory[];
  } catch (error) {
    console.error('Failed to get game history:', error);
    return [];
  }
};

// ============================================
// Game Challenge Operations
// ============================================

/**
 * Send game challenge to a friend
 */
export const sendGameChallenge = async (
  fromUser: User,
  toUserId: string,
  toUserEmail: string,
  roomId: string
): Promise<string> => {
  try {
    console.log('🎮 Sending game challenge from', fromUser.email, 'to', toUserEmail);
    
    // Check if there's already a pending challenge from this user
    const existingQuery = query(
      collection(db, 'game_challenges'),
      where('fromUserId', '==', fromUser.uid),
      where('status', '==', 'pending')
    );
    const existing = await getDocs(existingQuery);
    
    if (!existing.empty) {
      throw new Error('You already have a pending challenge. Wait 30s or cancel it first.');
    }
    
    // Create challenge (expires in 30 seconds)
    const now = Date.now();
    const docRef = await addDoc(collection(db, 'game_challenges'), {
      fromUserId: fromUser.uid,
      fromUserEmail: fromUser.email,
      fromUserDisplayName: fromUser.displayName,
      fromUserPhotoURL: fromUser.photoURL,
      toUserId,
      toUserEmail,
      roomId,
      status: 'pending',
      createdAt: now,
      expiresAt: now + 30 * 1000, // 30 seconds
      cooldownUntil: now + 30 * 1000, // 30 seconds cooldown
      // Player role assignments (for server to use)
      hostUserId: fromUser.uid, // fromUser is always ODD
      guestUserId: toUserId, // toUser is always EVEN
    });
    
    // console.log('✅ Game challenge sent successfully!');
    return docRef.id;
  } catch (error) {
    console.error('❌ Failed to send game challenge:', error);
    throw error;
  }
};

/**
 * Get game challenges (received)
 */
export const getGameChallenges = async (userId: string): Promise<GameChallenge[]> => {
  try {
    const now = Date.now();
    
    const q = query(
      collection(db, 'game_challenges'),
      where('toUserId', '==', userId),
      where('status', '==', 'pending')
    );
    
    const querySnapshot = await getDocs(q);
    const challenges: GameChallenge[] = [];
    
    for (const docSnap of querySnapshot.docs) {
      const data = docSnap.data();
      const challenge: GameChallenge = {
        id: docSnap.id,
        fromUserId: data.fromUserId,
        fromUserEmail: data.fromUserEmail,
        fromUserDisplayName: data.fromUserDisplayName,
        fromUserPhotoURL: data.fromUserPhotoURL,
        toUserId: data.toUserId,
        toUserEmail: data.toUserEmail,
        roomId: data.roomId,
        status: data.status,
        createdAt: data.createdAt,
        expiresAt: data.expiresAt,
        cooldownUntil: data.cooldownUntil || data.expiresAt,
      };
      
      // Auto-expire old challenges
      if (challenge.expiresAt < now) {
        await updateDoc(doc(db, 'game_challenges', docSnap.id), {
          status: 'expired',
        });
      } else {
        challenges.push(challenge);
      }
    }
    
    // Sort by newest first
    challenges.sort((a, b) => b.createdAt - a.createdAt);
    
    console.log('✅ Game challenges loaded:', challenges.length);
    return challenges;
  } catch (error) {
    console.error('❌ Failed to get game challenges:', error);
    return [];
  }
};

/**
 * Accept game challenge
 */
export const acceptGameChallenge = async (challengeId: string): Promise<string> => {
  try {
    const challengeDoc = await getDoc(doc(db, 'game_challenges', challengeId));
    
    if (!challengeDoc.exists()) {
      throw new Error('Challenge not found');
    }
    
    const challengeData = challengeDoc.data();
    const now = Date.now();
    
    // Check if expired
    if (challengeData.expiresAt < now) {
      await updateDoc(doc(db, 'game_challenges', challengeId), {
        status: 'expired',
      });
      throw new Error('Challenge has expired');
    }
    
    // Mark as accepted with timestamp
    const acceptedAt = Date.now();
    await updateDoc(doc(db, 'game_challenges', challengeId), {
      status: 'accepted',
      acceptedAt,
    });
    
    console.log('✅ Game challenge accepted!');
    return challengeData.roomId;
  } catch (error) {
    console.error('❌ Failed to accept challenge:', error);
    throw error;
  }
};

/**
 * Reject game challenge
 */
export const rejectGameChallenge = async (challengeId: string): Promise<void> => {
  try {
    await updateDoc(doc(db, 'game_challenges', challengeId), {
      status: 'rejected',
    });
    
    console.log('✅ Game challenge rejected');
  } catch (error) {
    console.error('❌ Failed to reject challenge:', error);
    throw error;
  }
};

/**
 * Decline game challenge during countdown (different from reject)
 * This is used when user sees "Match Starting" modal and clicks "Decline"
 */
export const declineGameChallenge = async (challengeId: string): Promise<void> => {
  try {
    await updateDoc(doc(db, 'game_challenges', challengeId), {
      status: 'declined',
    });
    
    console.log('✅ Game challenge declined during countdown');
  } catch (error) {
    console.error('❌ Failed to decline challenge:', error);
    throw error;
  }
};

/**
 * Check if user is in challenge cooldown
 */
export const getChallengeCooldown = async (userId: string): Promise<number> => {
  try {
    const q = query(
      collection(db, 'game_challenges'),
      where('fromUserId', '==', userId),
      where('status', '==', 'pending')
    );
    
    const snapshot = await getDocs(q);
    
    if (snapshot.empty) return 0;
    
    // Find the challenge with longest cooldown
    let maxCooldown = 0;
    snapshot.forEach(doc => {
      const data = doc.data();
      const cooldown = data.cooldownUntil - Date.now();
      if (cooldown > maxCooldown) {
        maxCooldown = cooldown;
      }
    });
    
    return Math.max(0, maxCooldown);
  } catch (error) {
    console.error('❌ Failed to check cooldown:', error);
    return 0;
  }
};

/**
 * Cancel own challenge
 */
export const cancelGameChallenge = async (userId: string): Promise<void> => {
  try {
    const q = query(
      collection(db, 'game_challenges'),
      where('fromUserId', '==', userId),
      where('status', '==', 'pending')
    );
    
    const snapshot = await getDocs(q);
    
    const promises = snapshot.docs.map(docSnap =>
      updateDoc(doc(db, 'game_challenges', docSnap.id), {
        status: 'cancelled',
      })
    );
    
    await Promise.all(promises);
    console.log('✅ Challenge cancelled');
  } catch (error) {
    console.error('❌ Failed to cancel challenge:', error);
    throw error;
  }
};

/**
 * Get challenges sent by user (to check if accepted or declined)
 */
export const getSentChallenges = async (userId: string): Promise<GameChallenge[]> => {
  try {
    const q = query(
      collection(db, 'game_challenges'),
      where('fromUserId', '==', userId),
      where('status', 'in', ['pending', 'accepted', 'declined', 'rejected'])
    );
    
    const querySnapshot = await getDocs(q);
    const challenges: GameChallenge[] = [];
    
    querySnapshot.docs.forEach(docSnap => {
      const data = docSnap.data();
      challenges.push({
        id: docSnap.id,
        fromUserId: data.fromUserId,
        fromUserEmail: data.fromUserEmail,
        fromUserDisplayName: data.fromUserDisplayName,
        fromUserPhotoURL: data.fromUserPhotoURL,
        toUserId: data.toUserId,
        toUserEmail: data.toUserEmail,
        roomId: data.roomId,
        status: data.status,
        createdAt: data.createdAt,
        expiresAt: data.expiresAt,
        cooldownUntil: data.cooldownUntil,
        acceptedAt: data.acceptedAt,
      });
    });
    
    console.log('📤 Sent challenges loaded:', challenges.length);
    return challenges;
  } catch (error) {
    console.error('❌ Failed to get sent challenges:', error);
    return [];
  }
};
