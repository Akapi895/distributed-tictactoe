import { db } from './config';
import { collection, query, where, getDocs, deleteDoc } from 'firebase/firestore';

/**
 * Cleanup match-related documents when a player leaves
 * Deletes both active_match and challenge documents
 */
export async function cleanupMatchDocuments(roomId: string, userId: string): Promise<void> {
  try {
    console.log(`🧹 Cleaning up match documents for room: ${roomId}, user: ${userId}`);
    
    // 1. Delete active_match document
    const activeMatchQuery = query(
      collection(db, 'active_matches'),
      where('roomId', '==', roomId)
    );
    
    const activeMatchSnapshot = await getDocs(activeMatchQuery);
    const deleteActiveMatchPromises = activeMatchSnapshot.docs.map(doc => 
      deleteDoc(doc.ref)
    );
    
    // 2. Delete challenge documents where user is participant
    const challengeQuery = query(
      collection(db, 'challenges'),
      where('roomId', '==', roomId)
    );
    
    const challengeSnapshot = await getDocs(challengeQuery);
    const deleteChallengePromises = challengeSnapshot.docs.map(doc => 
      deleteDoc(doc.ref)
    );
    
    // Execute all deletes
    await Promise.all([...deleteActiveMatchPromises, ...deleteChallengePromises]);
    
    console.log(`✅ Cleaned up ${activeMatchSnapshot.size} active_match(es) and ${challengeSnapshot.size} challenge(s)`);
  } catch (error) {
    console.error('❌ Failed to cleanup match documents:', error);
    // Don't throw - this is cleanup, shouldn't block user
  }
}

/**
 * Cleanup challenge document when declining or accepting
 */
export async function deleteChallengeDocument(challengeId: string): Promise<void> {
  try {
    const challengeRef = collection(db, 'challenges');
    const q = query(challengeRef, where('__name__', '==', challengeId));
    const snapshot = await getDocs(q);
    
    if (!snapshot.empty) {
      await deleteDoc(snapshot.docs[0].ref);
      console.log(`✅ Deleted challenge: ${challengeId}`);
    }
  } catch (error) {
    console.error('❌ Failed to delete challenge:', error);
  }
}
