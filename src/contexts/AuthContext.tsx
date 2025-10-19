import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User } from '../types/auth';
import { onAuthChange, signOutUser as firebaseSignOut } from '../firebase/auth';
import { saveUserProfile } from '../firebase/firestore';
import { setUserOnline, setUserOffline } from '../firebase/realtime';

// ============================================
// Auth Context Types
// ============================================

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

// ============================================
// Create Context
// ============================================

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// ============================================
// Auth Provider Component
// ============================================

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Listen to auth state changes
    const unsubscribe = onAuthChange(async (authUser) => {
      setUser(authUser);
      setLoading(false);

      if (authUser) {
        // Save/update user profile in Firestore
        try {
          await saveUserProfile(authUser);
          
          // Set online status in Realtime Database
          await setUserOnline(authUser.uid, authUser.displayName);
          
          console.log('✅ User logged in:', authUser.displayName);
        } catch (error) {
          console.error('Failed to save user profile:', error);
        }
      }
    });

    // Cleanup on unmount
    return () => {
      unsubscribe();
    };
  }, []);

  const signOut = async () => {
    try {
      // Set offline status before signing out
      if (user) {
        await setUserOffline(user.uid);
      }
      
      await firebaseSignOut();
      setUser(null);
      console.log('✅ User signed out');
    } catch (error) {
      console.error('Failed to sign out:', error);
      throw error;
    }
  };

  const value: AuthContextType = {
    user,
    loading,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// ============================================
// useAuth Hook
// ============================================

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  
  return context;
};
