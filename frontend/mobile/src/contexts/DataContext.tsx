import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { Asset } from '../data/types';
import { apiService } from '../services/api';
import { mockPositions } from '../data/mockData';
import { StorageService } from '../services/storage';
import { performanceCacheManager } from '../services/performanceCache';

export type DataMode = 'live' | 'demo';

/**
 * DataContext - Central state management for portfolio data
 * 
 * Manages authentication state, data modes (live vs demo), and provides
 * computed properties for positions data based on current mode.
 * Handles data persistence and smart caching for optimal performance.
 */

interface DataContextType {
  positions: Asset[]; // Computed property based on current mode
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  dataMode: DataMode;
  isAuthenticated: boolean;
  isCheckingAuth: boolean;
  hasCompletedOnboarding: boolean;
  refreshData: () => Promise<void>;
  switchToDemo: () => Promise<void>;
  switchToLive: () => Promise<{ success: boolean; needsAuth?: boolean }>;
  setAuthenticated: (authenticated: boolean) => Promise<void>;
  signOut: () => Promise<void>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export function useData(): DataContextType {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
}

interface DataProviderProps {
  children: ReactNode;
}

export function DataProvider({ children }: DataProviderProps) {
  // Store both live and demo data separately
  const [liveData, setLiveData] = useState<Asset[]>([]);
  const [demoData] = useState<Asset[]>(mockPositions); // Demo data is static
  const [dataMode, setDataMode] = useState<DataMode>('live');
  
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Bumped on sign-out so fetches started before it are ignored when they land
  const sessionRef = useRef(0);

  // Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
  
  // Computed property: return appropriate data based on current mode
  const positions = dataMode === 'live' ? liveData : demoData;

  const fetchLiveData = async (isRefresh = false) => {
    const session = sessionRef.current;
    try {
      setError(null);
      if (isRefresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      const positionsData = await apiService.getPositions();
      // A sign-out while this was in flight must not bring the live positions back
      if (session !== sessionRef.current) {
        return;
      }
      setLiveData(positionsData); // Store in live data
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch data';
      setError(errorMessage);
      console.error('Error fetching positions data:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const refreshData = async () => {
    // Only refresh if in live mode AND authenticated
    if (dataMode === 'live' && isAuthenticated) {
      await fetchLiveData(true);
    }
  };

  /**
   * Switch to demo mode and complete onboarding
   */
  const switchToDemo = async () => {
    setDataMode('demo');
    await StorageService.storeDataMode('demo');
    await StorageService.setOnboardingCompleted();
    setHasCompletedOnboarding(true);
  };

  /**
   * Switch to live mode with authentication and data validation
   */
  const switchToLive = async (): Promise<{ success: boolean; needsAuth?: boolean }> => {
    setError(null);
    
    const hasValidAuth = await StorageService.isAuthenticated();
    if (!hasValidAuth) {
      return { success: false, needsAuth: true };
    }
    
    if (liveData.length > 0) {
      // Use cached data for instant switch
      setDataMode('live');
      await StorageService.storeDataMode('live');
      return { success: true };
    } else {
      // Fetch fresh data with loading state
      setIsLoading(true);
      setDataMode('live');
      
      try {
        await fetchLiveData(false);
        await StorageService.storeDataMode('live');
        return { success: true };
      } catch (error) {
        console.error('Error fetching live data during switch:', error);
        setDataMode('demo');
        await StorageService.storeDataMode('demo');
        return { success: false };
      }
    }
  };

  // Check authentication, onboarding status, and data mode preference on app start
  useEffect(() => {
    const checkAppStatus = async () => {
      await StorageService.clearLegacyAccessCode();
      const hasValidAuth = await StorageService.isAuthenticated();
      const completedOnboarding = await StorageService.hasCompletedOnboarding();
      const storedDataMode = await StorageService.getDataMode();
      
      setIsAuthenticated(hasValidAuth);
      setHasCompletedOnboarding(completedOnboarding);
      setIsCheckingAuth(false);
      
      if (hasValidAuth) {
        // User is authenticated - use stored data mode preference or default to live
        const preferredMode = storedDataMode || 'live';
        setDataMode(preferredMode);
        
        if (preferredMode === 'live') {
          await fetchLiveData();
        } else {
          setIsLoading(false);
        }
        
        if (!completedOnboarding) {
          await StorageService.setOnboardingCompleted();
          setHasCompletedOnboarding(true);
        }
        
      } else if (completedOnboarding) {
        // User completed onboarding but not authenticated - use stored preference or default to demo
        const preferredMode = storedDataMode || 'demo';
        setDataMode(preferredMode);
        setIsLoading(false);
      } else {
        // New user - stay in live mode but don't fetch data
        // App.tsx will show WelcomeScreen for onboarding
        setIsLoading(false);
      }
    };
    
    checkAppStatus();
  }, []);

  // Function to update authentication status (called from WelcomeScreen)
  const setAuthenticatedAndFetchData = async (authenticated: boolean) => {
    setIsAuthenticated(authenticated);
    
    if (authenticated) {
      // Switch to live mode, fetch data, and mark onboarding completed
      setDataMode('live');
      await StorageService.storeDataMode('live'); // Save preference
      await fetchLiveData();
      await StorageService.setOnboardingCompleted();
      setHasCompletedOnboarding(true);
    }
  };

  /**
   * Signs out of Apple or leaves guest mode. Live data is dropped from memory too, so the
   * welcome screen is all that's left until someone signs in again.
   */
  const signOut = async () => {
    try {
      await StorageService.clearSession();
    } catch (err) {
      console.error('Error clearing session:', err);
    }
    sessionRef.current += 1;
    performanceCacheManager.clearCache();
    setLiveData([]);
    setError(null);
    setIsLoading(false);
    setIsRefreshing(false);
    setIsAuthenticated(false);
    setDataMode('live');
    setHasCompletedOnboarding(false);
  };

  const value: DataContextType = {
    positions, // This is the computed property
    isLoading,
    isRefreshing,
    error,
    dataMode,
    isAuthenticated,
    isCheckingAuth,
    hasCompletedOnboarding,
    refreshData,
    switchToDemo,
    switchToLive,
    setAuthenticated: setAuthenticatedAndFetchData,
    signOut,
  };

  return (
    <DataContext.Provider value={value}>
      {children}
    </DataContext.Provider>
  );
}