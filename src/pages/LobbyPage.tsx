import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, addDoc, query, where, limit, getDocs, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../contexts/AuthContext';
import {
  getFriends,
  sendFriendRequest,
  getFriendRequests,
  acceptFriendRequest,
  rejectFriendRequest,
  joinMatchmakingQueue,
  leaveMatchmakingQueue,
  getMatchmakingQueue,
  sendGameChallenge,
  getGameChallenges,
  acceptGameChallenge,
  rejectGameChallenge,
  getChallengeCooldown,
  cancelGameChallenge,
  getUserProfile,
  getSentChallenges,
  declineGameChallenge,
} from '../firebase/firestore';
import { listenToUsersStatus } from '../firebase/realtime';
import type { Friend, FriendRequest, OnlineStatusMap, GameChallenge } from '../types/auth';
import type { MatchmakingEntry } from '../types/game';
import MatchStartingModal from '../components/MatchStartingModal';

export default function LobbyPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  // State
  const [friends, setFriends] = useState<Friend[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [gameChallenges, setGameChallenges] = useState<GameChallenge[]>([]);
  const [onlineStatus, setOnlineStatus] = useState<OnlineStatusMap>({});
  const [matchmakingQueue, setMatchmakingQueue] = useState<MatchmakingEntry[]>([]);
  const [inQueue, setInQueue] = useState(false);
  const [queueEntryId, setQueueEntryId] = useState<string | null>(null);
  const [isCreatingMatch, setIsCreatingMatch] = useState(false); // Prevent duplicate match creation

  // Challenge cooldown
  const [challengeCooldown, setChallengeCooldown] = useState(0);
  
  // Match starting modal
  const [showMatchStarting, setShowMatchStarting] = useState(false);
  const [matchOpponentName, setMatchOpponentName] = useState('');
  const [matchOpponentPhoto, setMatchOpponentPhoto] = useState<string | null>(null);
  const [pendingRoomId, setPendingRoomId] = useState<string | null>(null);
  const [processedChallengeId, setProcessedChallengeId] = useState<string | null>(null);
  const [currentChallengeId, setCurrentChallengeId] = useState<string | null>(null); // Track current challenge being shown
  const [matchAcceptedAt, setMatchAcceptedAt] = useState<number | undefined>(undefined); // Timestamp for countdown sync

  // Add Friend Form
  const [friendEmail, setFriendEmail] = useState('');
  const [addFriendLoading, setAddFriendLoading] = useState(false);
  const [addFriendError, setAddFriendError] = useState<string | null>(null);
  const [addFriendSuccess, setAddFriendSuccess] = useState(false);

  // Loading states
  const [loading, setLoading] = useState(true);

  // ============================================
  // Load Initial Data
  // ============================================

  // Clear pending state on mount (in case user left a game)
  useEffect(() => {
    console.log('🏠 LobbyPage mounted - Clearing pending match state');
    setPendingRoomId(null);
    setShowMatchStarting(false);
    setCurrentChallengeId(null);
  }, []);

  // Close modal if pendingRoomId is cleared (user left game)
  useEffect(() => {
    if (!pendingRoomId && showMatchStarting) {
      console.log('⚠️ Pending room cleared - closing match starting modal');
      setShowMatchStarting(false);
    }
  }, [pendingRoomId, showMatchStarting]);

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }

    // Load data only on mount
    loadData();
  }, [user, navigate]);
  
  // Separate effect for cleanup
  useEffect(() => {
    // Cleanup when user closes tab/browser or navigates away
    const handleBeforeUnload = () => {
      if (queueEntryId) {
        // Try to leave queue (best effort - may not complete if tab closes)
        leaveMatchmakingQueue(queueEntryId).catch(() => {});
      }
    };
    
    window.addEventListener('beforeunload', handleBeforeUnload);
    
    // Cleanup on component unmount
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      
      if (queueEntryId) {
        leaveMatchmakingQueue(queueEntryId).catch(err => 
          console.error('Failed to leave queue on unmount:', err)
        );
      }
    };
  }, [queueEntryId]);

  const loadData = async () => {
    if (!user) return;

    try {
      // Only show loading spinner on initial mount (when no data exists)
      if (friends.length === 0 && friendRequests.length === 0) {
        setLoading(true);
      }

      // Load friends, friend requests, and game challenges
      const [friendsData, requestsData, challengesData] = await Promise.all([
        getFriends(user.uid),
        getFriendRequests(user.uid),
        getGameChallenges(user.uid),
      ]);

      setFriends(friendsData);
      setFriendRequests(requestsData);
      setGameChallenges(challengesData);

      // Online status will be handled by separate useEffect
    } catch (error) {
      console.error('Failed to load lobby data:', error);
    } finally {
      setLoading(false);
    }
  };

  // ============================================
  // Listen to Friends' Online Status
  // ============================================

  useEffect(() => {
    if (friends.length === 0) {
      setOnlineStatus({}); // Clear status if no friends
      return;
    }

    const friendIds = friends.map(f => f.friendId);
    console.log('👥 Subscribing to online status for friends:', friendIds);
    const unsubscribe = listenToUsersStatus(friendIds, setOnlineStatus);

    return () => {
      console.log('👥 Unsubscribing from online status');
      unsubscribe();
    };
  }, [friends]); // Re-subscribe when friends list changes

  // ============================================
  // Friend Requests & Game Challenges Polling (Real-time updates)
  // ============================================

  useEffect(() => {
    if (!user) return;

    const interval = setInterval(async () => {
      const [friendsData, requests, receivedChallenges, sentChallenges] = await Promise.all([
        getFriends(user.uid),
        getFriendRequests(user.uid),
        getGameChallenges(user.uid),
        getSentChallenges(user.uid),
      ]);
      
      setFriends(friendsData);
      setFriendRequests(requests);
      setGameChallenges(receivedChallenges);
      
      // Check if any sent challenge was accepted
      const acceptedChallenge = sentChallenges.find(c => c.status === 'accepted');
      if (acceptedChallenge && acceptedChallenge.id !== processedChallengeId) {
        console.log('🎉 Challenge accepted by opponent!', acceptedChallenge);
        
        // Mark as processed to avoid showing modal multiple times
        setProcessedChallengeId(acceptedChallenge.id);
        setCurrentChallengeId(acceptedChallenge.id);
        
        // Get opponent's profile
        const opponentProfile = await getUserProfile(acceptedChallenge.toUserId);
        
        // Show match starting modal with sync timestamp
        setMatchOpponentName(opponentProfile?.displayName || acceptedChallenge.toUserEmail || 'Unknown');
        setMatchOpponentPhoto(opponentProfile?.photoURL || null);
        setPendingRoomId(acceptedChallenge.roomId);
        setMatchAcceptedAt(acceptedChallenge.acceptedAt); // Sync countdown
        setShowMatchStarting(true);
        
        // Clear cooldown since challenge was accepted
        setChallengeCooldown(0);
      } else if (acceptedChallenge && acceptedChallenge.id === processedChallengeId) {
        // Challenge already processed - ensure modal is not stuck open
        // This handles the case where user left game but polling still detects accepted challenge
        if (showMatchStarting && !pendingRoomId) {
          console.log('⚠️ Detected already-processed challenge with modal open but no pending room - closing modal');
          setShowMatchStarting(false);
        }
      }
      
      // Check if any sent challenge was rejected (only if NOT already processed)
      const rejectedChallenge = sentChallenges.find(
        c => c.status === 'rejected' && c.id !== processedChallengeId
      );
      if (rejectedChallenge) {
        console.log('❌ Challenge rejected by opponent');
        
        // Mark as processed FIRST to prevent multiple alerts
        setProcessedChallengeId(rejectedChallenge.id);
        
        // Clear cooldown and notify user
        setChallengeCooldown(0);
      }
      
      // Check if current challenge was declined by opponent (during countdown)
      if (currentChallengeId) {
        const currentChallenge = sentChallenges.find(c => c.id === currentChallengeId);
        if (currentChallenge && currentChallenge.status === 'declined') {
          console.log('😔 Opponent declined the match');
          // Close modal and reset
          setShowMatchStarting(false);
          setCurrentChallengeId(null);
          setPendingRoomId(null);
          setProcessedChallengeId(currentChallenge.id);
          alert('Opponent declined the match');
        }
      }
    }, 3000); // Poll every 3 seconds

    return () => clearInterval(interval);
  }, [user, processedChallengeId, currentChallengeId]);

  // ============================================
  // Matchmaking Queue Polling
  // ============================================

  useEffect(() => {
    const interval = setInterval(async () => {
      const queue = await getMatchmakingQueue();
      setMatchmakingQueue(queue);

      // Auto-match if 2+ players in queue and I'm in queue
      if (inQueue && queue.length >= 2 && user) {
        // Find the first 2 players in queue (oldest first due to orderBy joinedAt)
        const firstPlayer = queue[0];
        const secondPlayer = queue[1];

        // If I'm one of the first 2 players
        if (firstPlayer.userId === user.uid || secondPlayer.userId === user.uid) {
          // The player who joined first (firstPlayer) becomes the host
          const isHost = firstPlayer.userId === user.uid;
          const otherPlayer = isHost ? secondPlayer : firstPlayer;

          if (isHost) {
            // Host creates room and stores it in Firestore
            handleMatchAsHost(otherPlayer);
          }
          // Guest will detect match via checkForMatch polling
        }
      }
      
      // Check if I got matched (works for both host and guest)
      await checkForMatch();
    }, 2000); // Poll every 2 seconds

    return () => clearInterval(interval);
  }, [inQueue, user, pendingRoomId, queueEntryId, isCreatingMatch]);

  // ============================================
  // Add Friend
  // ============================================

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user || !friendEmail.trim()) return;

    try {
      setAddFriendLoading(true);
      setAddFriendError(null);
      setAddFriendSuccess(false);

      await sendFriendRequest(user, friendEmail.trim());

      setAddFriendSuccess(true);
      setFriendEmail('');

      // Auto-hide success message
      setTimeout(() => setAddFriendSuccess(false), 3000);
    } catch (error: any) {
      setAddFriendError(error.message || 'Failed to send friend request');
    } finally {
      setAddFriendLoading(false);
    }
  };

  // ============================================
  // Accept/Reject Friend Request
  // ============================================

  const handleAcceptRequest = async (request: FriendRequest) => {
    try {
      await acceptFriendRequest(request.id, request);
      
      // Immediately update UI - remove from requests and add to friends
      setFriendRequests(prev => prev.filter(r => r.id !== request.id));
      
      // Add to friends list immediately (optimistic update)
      const newFriend: Friend = {
        id: `temp-${Date.now()}`, // Temporary ID, will be replaced by server
        userId: user!.uid,
        friendId: request.fromUserId,
        friendEmail: request.fromUserEmail,
        friendDisplayName: request.fromUserDisplayName,
        friendPhotoURL: request.fromUserPhotoURL,
        status: 'accepted',
        createdAt: Date.now(),
      };
      setFriends(prev => [...prev, newFriend]);
      
      console.log('✅ Friend request accepted, UI updated');
      
      // Polling will sync from server automatically - no need to reload
    } catch (error) {
      console.error('Failed to accept request:', error);
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    try {
      await rejectFriendRequest(requestId);
      setFriendRequests(prev => prev.filter(r => r.id !== requestId));
    } catch (error) {
      console.error('Failed to reject request:', error);
    }
  };

  // ============================================
  // Matchmaking
  // ============================================

  const handleJoinQueue = async () => {
    if (!user) return;

    try {
      const entryId = await joinMatchmakingQueue(user);
      setQueueEntryId(entryId);
      setInQueue(true);
    } catch (error) {
      console.error('Failed to join queue:', error);
    }
  };

  const handleLeaveQueue = async () => {
    if (!queueEntryId) return;

    try {
      await leaveMatchmakingQueue(queueEntryId);
      setQueueEntryId(null);
      setInQueue(false);
      setIsCreatingMatch(false); // Reset flag when leaving queue
    } catch (error) {
      console.error('Failed to leave queue:', error);
    }
  };

  /**
   * Cleanup matchmaking data when user logs out
   */
  const cleanupMatchmakingData = async () => {
    if (!user) return;

    try {
      // Leave matchmaking queue if in queue
      if (queueEntryId) {
        await leaveMatchmakingQueue(queueEntryId);
        console.log('✅ Left matchmaking queue on logout');
      }

      // Delete any active matches where user is host or guest
      const qHost = query(
        collection(db, 'active_matches'),
        where('hostId', '==', user.uid)
      );
      
      const qGuest = query(
        collection(db, 'active_matches'),
        where('guestId', '==', user.uid)
      );

      const [hostSnapshot, guestSnapshot] = await Promise.all([
        getDocs(qHost),
        getDocs(qGuest)
      ]);

      const deletePromises: Promise<void>[] = [];
      
      hostSnapshot.forEach(doc => {
        deletePromises.push(deleteDoc(doc.ref));
      });
      
      guestSnapshot.forEach(doc => {
        deletePromises.push(deleteDoc(doc.ref));
      });

      if (deletePromises.length > 0) {
        await Promise.all(deletePromises);
        console.log(`✅ Deleted ${deletePromises.length} active match(es) on logout`);
      }
    } catch (error) {
      console.error('Failed to cleanup matchmaking data:', error);
    }
  };

  /**
   * Handle logout with cleanup
   */
  const handleLogout = async () => {
    await cleanupMatchmakingData();
    await signOut();
  };

  /**
   * Host creates room and stores match info in Firestore
   */
  const handleMatchAsHost = async (otherPlayer: MatchmakingEntry) => {
    if (!user || !queueEntryId || isCreatingMatch) return;

    try {
      setIsCreatingMatch(true); // Prevent duplicate calls
      
      // Generate room ID
      const roomId = `room_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const matchedAt = Date.now();

      // Store match in Firestore with matchedAt timestamp
      await addDoc(collection(db, 'active_matches'), {
        roomId,
        hostId: user.uid,
        guestId: otherPlayer.userId,
        createdAt: matchedAt,
        matchedAt, // For countdown sync
        status: 'matched', // Track match status
      });

      console.log('🎮 Match created as host:', { roomId, guest: otherPlayer.userEmail });

      // Leave queue
      await leaveMatchmakingQueue(queueEntryId);
      setInQueue(false);
      setQueueEntryId(null);

      // Show countdown modal (will be triggered by polling detection)
      // Don't navigate immediately - let modal countdown handle it
    } catch (error) {
      console.error('Failed to create match:', error);
      setIsCreatingMatch(false); // Reset on error
    }
  };

  /**
   * Detect if I got matched (for both host and guest)
   * This runs in polling interval to check active_matches collection
   */
  const checkForMatch = async () => {
    if (!user || !inQueue) return;

    try {
      // Query for matches where I'm either host or guest
      const qHost = query(
        collection(db, 'active_matches'),
        where('hostId', '==', user.uid),
        where('status', '==', 'matched'),
        limit(1)
      );
      
      const qGuest = query(
        collection(db, 'active_matches'),
        where('guestId', '==', user.uid),
        where('status', '==', 'matched'),
        limit(1)
      );

      const [hostSnapshot, guestSnapshot] = await Promise.all([
        getDocs(qHost),
        getDocs(qGuest)
      ]);

      const matchDoc = !hostSnapshot.empty ? hostSnapshot.docs[0] : 
                       !guestSnapshot.empty ? guestSnapshot.docs[0] : null;

      if (matchDoc) {
        const matchData = matchDoc.data();
        const { roomId, matchedAt, hostId, guestId } = matchData;
        
        // Check if we've already processed this match
        if (pendingRoomId === roomId) {
          return; // Already showing modal for this match
        }

        const isHost = hostId === user.uid;
        const opponentId = isHost ? guestId : hostId;

        // Get opponent profile
        const opponentProfile = await getUserProfile(opponentId);

        console.log(`🎉 Match found! Room: ${roomId}, Opponent: ${opponentProfile?.displayName || 'Unknown'}`);

        // Leave queue
        if (queueEntryId) {
          await leaveMatchmakingQueue(queueEntryId);
          setInQueue(false);
          setQueueEntryId(null);
        }

        // Show countdown modal
        setMatchOpponentName(opponentProfile?.displayName || opponentProfile?.email || 'Unknown');
        setMatchOpponentPhoto(opponentProfile?.photoURL || null);
        setPendingRoomId(roomId);
        setMatchAcceptedAt(matchedAt);
        setShowMatchStarting(true);
      }
    } catch (error) {
      console.error('Failed to check for match:', error);
    }
  };

  // ============================================
  // Challenge Friend
  // ============================================

  const handleChallengeFriend = async (friend: Friend) => {
    if (!user) return;

    try {
      // Generate room ID
      const roomId = `room_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      // Send challenge to friend
      await sendGameChallenge(
        user,
        friend.friendId,
        friend.friendEmail,
        roomId
      );

      // Start cooldown countdown
      setChallengeCooldown(30);
      
      // Show success message
      // alert(`✅ Challenge sent to ${friend.friendDisplayName || friend.friendEmail}!\nYou cannot send another challenge for 30 seconds.`);
    } catch (error) {
      console.error('Failed to send challenge:', error);
      alert(error instanceof Error ? error.message : 'Failed to send challenge');
    }
  };

  // ============================================
  // Handle Game Challenges
  // ============================================

  const handleAcceptChallenge = async (challenge: GameChallenge) => {
    try {
      // Get challenger's profile for the modal
      const challengerProfile = await getUserProfile(challenge.fromUserId);
      
      // Accept challenge (this sets acceptedAt timestamp)
      const roomId = await acceptGameChallenge(challenge.id);
      
      // Track this challenge
      setCurrentChallengeId(challenge.id);
      setProcessedChallengeId(challenge.id);
      
      // Show match starting modal with current timestamp (since we just accepted)
      setMatchOpponentName(challengerProfile?.displayName || challenge.fromUserDisplayName || 'Unknown');
      setMatchOpponentPhoto(challengerProfile?.photoURL || challenge.fromUserPhotoURL);
      setPendingRoomId(roomId);
      setMatchAcceptedAt(Date.now()); // Use current time since we just accepted
      setShowMatchStarting(true);
    } catch (error) {
      console.error('Failed to accept challenge:', error);
      alert(error instanceof Error ? error.message : 'Failed to accept challenge');
    }
  };

  const handleRejectChallenge = async (challengeId: string) => {
    try {
      await rejectGameChallenge(challengeId);
      // Remove from local state
      setGameChallenges(prev => prev.filter(c => c.id !== challengeId));
    } catch (error) {
      console.error('Failed to reject challenge:', error);
    }
  };

  const handleDeclineMatch = async () => {
    if (!currentChallengeId) return;
    
    try {
      // Mark challenge as declined in Firestore
      await declineGameChallenge(currentChallengeId);
      
      // Close modal and reset state
      setShowMatchStarting(false);
      setCurrentChallengeId(null);
      setPendingRoomId(null);
      setProcessedChallengeId(null);
      
      console.log('✅ Match declined successfully');
    } catch (error) {
      console.error('Failed to decline match:', error);
    }
  };

  const handleCancelChallenge = async () => {
    if (!user) return;
    
    try {
      await cancelGameChallenge(user.uid);
      setChallengeCooldown(0);
      setProcessedChallengeId(null); // Reset processed challenge
      alert('✅ Challenge cancelled');
    } catch (error) {
      console.error('Failed to cancel challenge:', error);
    }
  };

  const handleMatchStartComplete = () => {
    setShowMatchStarting(false);
    setIsCreatingMatch(false); // Reset match creation flag
    // Don't reset processedChallengeId - keep it to prevent re-showing modal
    setCurrentChallengeId(null); // Reset current challenge
    
    // Only navigate if we still have a pending room (user didn't leave)
    if (pendingRoomId) {
      console.log('🎮 Navigating to game room:', pendingRoomId);
      navigate(`/game/${pendingRoomId}`);
    } else {
      console.log('⚠️ No pending room, staying in lobby');
    }
  };

  // ============================================
  // Cooldown Countdown
  // ============================================

  useEffect(() => {
    if (challengeCooldown <= 0) return;

    const timer = setInterval(() => {
      setChallengeCooldown(prev => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [challengeCooldown]);

  // Check cooldown on mount
  useEffect(() => {
    if (!user) return;

    const checkCooldown = async () => {
      const cooldown = await getChallengeCooldown(user.uid);
      setChallengeCooldown(Math.ceil(cooldown / 1000));
    };

    checkCooldown();
  }, [user]);

  // ============================================
  // Render
  // ============================================

  if (!user || loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-[#1E90FF] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <div className="text-white text-xl font-semibold">Loading...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-2xl p-6 mb-6 shadow-xl">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              {user.photoURL && (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'User'}
                  className="w-14 h-14 rounded-full border-3 border-[#1E90FF] shadow-lg"
                />
              )}
              <div>
                <h1 className="text-2xl font-bold text-white">
                  {user.displayName || 'Player'}
                </h1>
                <p className="text-slate-400 text-sm">{user.email}</p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="bg-red-500/90 hover:bg-red-600 text-white px-6 py-2.5 rounded-xl font-semibold
                transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
            >
              Logout
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Friends */}
          <div className="lg:col-span-2 space-y-6">
            {/* Challenge Cooldown Warning */}
            {challengeCooldown > 0 && (
              <div className="bg-amber-500/20 border-l-4 border-amber-500 rounded-xl p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="text-3xl">⏱️</div>
                  <div>
                    <p className="text-white font-semibold">Challenge Cooldown Active</p>
                    <p className="text-amber-300 text-sm">
                      You can send another challenge in {challengeCooldown} seconds
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleCancelChallenge}
                  className="bg-slate-700 hover:bg-slate-600 text-white px-4 py-2 rounded-lg
                    transition-all text-sm font-semibold whitespace-nowrap"
                >
                  Cancel Challenge
                </button>
              </div>
            )}

            {/* Add Friend */}
            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-2xl p-6 shadow-xl">
              <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                <span className="text-2xl">➕</span>
                <span>Add Friend</span>
              </h2>

              <form onSubmit={handleAddFriend} className="space-y-3">
                <input
                  type="email"
                  value={friendEmail}
                  onChange={(e) => setFriendEmail(e.target.value)}
                  placeholder="friend@example.com"
                  className="w-full px-4 py-3 rounded-xl bg-slate-700/50 text-white placeholder-slate-400
                    border-2 border-slate-600 focus:border-[#1E90FF] focus:outline-none transition-all"
                  disabled={addFriendLoading}
                />

                <button
                  type="submit"
                  disabled={addFriendLoading || !friendEmail.trim()}
                  className="w-full bg-gradient-to-r from-[#1E90FF] to-[#0066CC] hover:from-[#0080FF] hover:to-[#0055BB] 
                    text-white font-semibold py-3 rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                    disabled:opacity-50 disabled:cursor-not-allowed transform hover:-translate-y-0.5"
                >
                  {addFriendLoading ? 'Sending...' : 'Send Request'}
                </button>

                {addFriendError && (
                  <div className="p-3 bg-red-500/20 border-l-4 border-red-500 text-red-300 rounded-lg text-sm animate-shake">
                    {addFriendError}
                  </div>
                )}

                {addFriendSuccess && (
                  <div className="p-3 bg-[#1E90FF]/20 border-l-4 border-[#1E90FF] text-blue-300 rounded-lg text-sm">
                    ✅ Friend request sent!
                  </div>
                )}
              </form>
            </div>

            {/* Friend Requests */}
            {friendRequests.length > 0 && (
              <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-2xl p-6 shadow-xl">
                <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <span className="text-2xl">📬</span>
                  <span>Friend Requests</span>
                  <span className="ml-auto bg-[#1E90FF] text-white text-sm px-3 py-1 rounded-full">
                    {friendRequests.length}
                  </span>
                </h2>

                <div className="space-y-3">
                  {friendRequests.map((request) => (
                    <div
                      key={request.id}
                      className="bg-slate-700/50 rounded-xl p-4 flex items-center justify-between gap-4 border border-slate-600
                        hover:border-[#1E90FF]/50 transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {request.fromUserPhotoURL && (
                          <img
                            src={request.fromUserPhotoURL}
                            alt={request.fromUserDisplayName || 'User'}
                            className="w-12 h-12 rounded-full border-2 border-[#1E90FF]"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-white font-semibold truncate">
                            {request.fromUserDisplayName || 'Unknown'}
                          </p>
                          <p className="text-slate-400 text-sm truncate">{request.fromUserEmail}</p>
                        </div>
                      </div>

                      <div className="flex gap-2 flex-shrink-0">
                        <button
                          onClick={() => handleAcceptRequest(request)}
                          className="bg-[#1E90FF] hover:bg-[#0080FF] text-white px-4 py-2 rounded-lg
                            transition-all duration-200 text-sm font-semibold shadow-md hover:shadow-lg"
                        >
                          ✓
                        </button>
                        <button
                          onClick={() => handleRejectRequest(request.id)}
                          className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg
                            transition-all duration-200 text-sm font-semibold shadow-md hover:shadow-lg"
                        >
                          ✗
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Game Challenges */}
            {gameChallenges.length > 0 && (
              <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-6 
                border-2 border-amber-500/50 shadow-xl shadow-amber-500/10">
                <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <span className="text-2xl">🎮</span>
                  <span>Game Challenges</span>
                  <span className="ml-auto bg-amber-500 text-white text-sm px-3 py-1 rounded-full animate-pulse">
                    {gameChallenges.length}
                  </span>
                </h2>

                <div className="space-y-3">
                  {gameChallenges.map((challenge) => {
                    const timeLeft = Math.max(0, Math.floor((challenge.expiresAt - Date.now()) / 1000));
                    const minutes = Math.floor(timeLeft / 60);
                    const seconds = timeLeft % 60;

                    return (
                      <div
                        key={challenge.id}
                        className="bg-gradient-to-r from-slate-700/50 to-amber-900/20 rounded-xl p-4 
                          flex items-center justify-between gap-4 border-2 border-amber-500/30
                          hover:border-amber-500/60 transition-all shadow-lg"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {challenge.fromUserPhotoURL && (
                            <img
                              src={challenge.fromUserPhotoURL}
                              alt={challenge.fromUserDisplayName || 'User'}
                              className="w-12 h-12 rounded-full border-2 border-amber-500"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-white font-semibold truncate">
                              {challenge.fromUserDisplayName || 'Unknown'} challenges you!
                            </p>
                            <p className="text-amber-300 text-sm truncate">
                              ⏱️ {minutes}:{seconds.toString().padStart(2, '0')} left
                            </p>
                          </div>
                        </div>

                        <div className="flex gap-2 flex-shrink-0">
                          <button
                            onClick={() => handleAcceptChallenge(challenge)}
                            className="bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 
                              text-white px-5 py-2 rounded-lg transition-all duration-200 text-sm font-semibold shadow-md 
                              hover:shadow-lg transform hover:-translate-y-0.5"
                          >
                            ⚔️ Accept
                          </button>
                          <button
                            onClick={() => handleRejectChallenge(challenge.id)}
                            className="bg-slate-600 hover:bg-slate-700 text-white px-4 py-2 rounded-lg
                              transition-all duration-200 text-sm font-semibold shadow-md hover:shadow-lg"
                          >
                            ✗
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Friends List */}
            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-2xl p-6 shadow-xl">
              <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                <span className="text-2xl">👥</span>
                <span>Friends</span>
                <span className="ml-auto bg-slate-700 text-slate-300 text-sm px-3 py-1 rounded-full">
                  {friends.length}
                </span>
              </h2>

              {friends.length === 0 ? (
                <div className="text-center py-12">
                  <div className="text-6xl mb-4">😊</div>
                  <p className="text-slate-400">No friends yet</p>
                  <p className="text-slate-500 text-sm mt-1">Add some using the form above!</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {friends.map((friend) => {
                    const status = onlineStatus[friend.friendId];
                    const isOnline = status?.online || false;
                    const inGame = status?.inGame || false;

                    return (
                      <div
                        key={friend.id}
                        className="bg-slate-700/50 rounded-xl p-4 flex items-center justify-between gap-4 border border-slate-600
                          hover:border-slate-500 transition-all"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {friend.friendPhotoURL && (
                            <img
                              src={friend.friendPhotoURL}
                              alt={friend.friendDisplayName || 'Friend'}
                              className="w-12 h-12 rounded-full border-2 border-slate-600"
                            />
                          )}

                          <div className="min-w-0">
                            <p className="text-white font-semibold truncate">
                              {friend.friendDisplayName || 'Unknown'}
                            </p>
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-2.5 h-2.5 rounded-full ${
                                  isOnline ? 'bg-emerald-400 shadow-lg shadow-emerald-400/50' : 'bg-slate-500'
                                }`}
                              />
                              <p className="text-slate-400 text-sm">
                                {inGame ? 'In Game' : isOnline ? 'Online' : 'Offline'}
                              </p>
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => handleChallengeFriend(friend)}
                          disabled={!isOnline || inGame || challengeCooldown > 0}
                          className="bg-gradient-to-r from-[#1E90FF] to-[#0066CC] hover:from-[#0080FF] hover:to-[#0055BB] 
                            text-white px-5 py-2 rounded-lg transition-all duration-200 
                            disabled:opacity-40 disabled:cursor-not-allowed text-sm font-semibold shadow-md hover:shadow-lg
                            flex-shrink-0 transform hover:-translate-y-0.5 min-w-[110px]"
                        >
                          {challengeCooldown > 0 
                            ? `⏱️ ${challengeCooldown}s`
                            : '🎮 Challenge'
                          }
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Matchmaking */}
          <div className="space-y-6">
            {/* Random Match */}
            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-2xl p-6 shadow-xl">
              <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                <span className="text-2xl">🎲</span>
                <span>Random Match</span>
              </h2>

              {!inQueue ? (
                <button
                  onClick={handleJoinQueue}
                  disabled={challengeCooldown > 0}
                  className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 
                    text-white font-bold py-4 rounded-xl transition-all duration-200 transform hover:scale-105 shadow-lg hover:shadow-xl
                    disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none"
                >
                  {challengeCooldown > 0 
                    ? `⏱️ Cooldown: ${challengeCooldown}s`
                    : 'Find Opponent'
                  }
                </button>
              ) : (
                <div className="space-y-4">
                  <div className="bg-amber-500/20 border-2 border-amber-500 rounded-xl p-4 text-center">
                    <div className="flex items-center justify-center gap-3 mb-2">
                      <div className="w-3 h-3 bg-amber-400 rounded-full animate-pulse" />
                      <p className="text-white font-semibold">Searching...</p>
                    </div>
                    <p className="text-slate-300 text-sm">
                      {matchmakingQueue.length} {matchmakingQueue.length === 1 ? 'player' : 'players'} in queue
                    </p>
                  </div>

                  <button
                    onClick={handleLeaveQueue}
                    className="w-full bg-slate-700 hover:bg-slate-600 text-white py-3 rounded-xl
                      transition-all duration-200 font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            {/* Stats */}
            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-2xl p-6 shadow-xl">
              <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <span className="text-xl">📊</span>
                <span>Stats</span>
              </h3>
              <div className="space-y-3">
                <div className="flex justify-between items-center p-3 bg-slate-700/50 rounded-lg">
                  <span className="text-slate-400">Friends</span>
                  <span className="text-white font-bold">{friends.length}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-700/50 rounded-lg">
                  <span className="text-slate-400">Online</span>
                  <span className="text-[#1E90FF] font-bold">
                    {Object.values(onlineStatus).filter(s => s.online).length}
                  </span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-700/50 rounded-lg">
                  <span className="text-slate-400">Requests</span>
                  <span className="text-amber-400 font-bold">{friendRequests.length}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Match Starting Modal */}
      {showMatchStarting && (
        <MatchStartingModal
          opponentName={matchOpponentName}
          opponentPhoto={matchOpponentPhoto}
          onComplete={handleMatchStartComplete}
          onDecline={handleDeclineMatch}
          acceptedAt={matchAcceptedAt}
        />
      )}
    </div>
  );
}
