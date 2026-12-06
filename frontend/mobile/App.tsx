import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ChartSpline, ChartPie, Eye } from 'lucide-react-native';

import PortfolioScreen from './src/screens/PortfolioScreen';
import AllocationsScreen from './src/screens/AllocationsScreen';
import WatchListScreen from './src/screens/WatchListScreen';
import AssetDetailScreen from './src/screens/AssetDetailScreen';
import WelcomeScreen from './src/screens/WelcomeScreen';
import { DataProvider, useData } from './src/contexts/DataContext';
import { theme } from './src/styles/theme';
import { TIMING } from './src/constants';
import LaunchScreen from './src/components/LaunchScreen';

// Keep the native splash up until LaunchScreen has laid out its identical copy of the mark
SplashScreen.preventAutoHideAsync().catch(() => {});

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// Portfolio stack navigator
function PortfolioStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Stack.Screen name="PortfolioMain" component={PortfolioScreen} />
      <Stack.Screen name="AssetDetail" component={AssetDetailScreen} />
    </Stack.Navigator>
  );
}

// Watch list stack navigator - mirrors PortfolioStack so back returns to the watch list
function WatchListStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Stack.Screen name="WatchListMain" component={WatchListScreen} />
      <Stack.Screen name="AssetDetail" component={AssetDetailScreen} />
    </Stack.Navigator>
  );
}

// Main app content component (inside DataProvider)
function AppContent() {
  const { isAuthenticated, isCheckingAuth, hasCompletedOnboarding, setAuthenticated, switchToDemo } = useData();

  // LaunchOverlay covers the screen while checking authentication, so there is nothing to render yet
  if (isCheckingAuth) {
    return null;
  }

  // Show welcome screen for new users (haven't completed onboarding)
  if (!hasCompletedOnboarding) {
    return (
      <WelcomeScreen
        onAuthenticationSuccess={() => setAuthenticated(true)}
        onDemoMode={() => switchToDemo()}
      />
    );
  }

  // Show main app if authenticated
  return (
    <Tab.Navigator
      initialRouteName="Portfolio"
      screenOptions={({ route }) => ({
        tabBarIcon: ({ color, size }) => {
          if (route.name === 'Watch List') {
            return <Eye size={size} color={color} />;
          } else if (route.name === 'Portfolio') {
            return <ChartSpline size={size} color={color} />;
          } else if (route.name === 'Allocations') {
            return <ChartPie size={size} color={color} />;
          }
          return null;
        },
        tabBarActiveTintColor: theme.colors.foreground,
        tabBarInactiveTintColor: theme.colors.muted,
        tabBarStyle: {
          backgroundColor: theme.colors.background,
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
          paddingTop: 8,
          height: 90,
        },
        tabBarLabelStyle: {
          marginTop: 4,
        },
        headerShown: false,
      })}
    >
      <Tab.Screen name="Watch List" component={WatchListStack} />
      <Tab.Screen name="Portfolio" component={PortfolioStack} />
      <Tab.Screen name="Allocations" component={AllocationsScreen} />
    </Tab.Navigator>
  );
}

// Covers the app with LaunchScreen during the first launch only: while checking auth, and while an
// authenticated live session loads its first positions (success or error). Welcome and demo paths
// never start that load, so the overlay fades as soon as auth is checked. Once faded it unmounts for
// good; later loads and refreshes use each screen's own loading state.
function LaunchOverlay() {
  const { isCheckingAuth, isLoading, positions } = useData();
  const isLaunching = isCheckingAuth || (isLoading && positions.length === 0);

  const [isDismissed, setIsDismissed] = useState(false);
  const [isFading, setIsFading] = useState(false);
  const opacity = useRef(new Animated.Value(1)).current;

  // Fade out over the already-rendered app the first time it becomes ready
  useEffect(() => {
    if (isLaunching || isFading) return;
    setIsFading(true);
    Animated.timing(opacity, {
      toValue: 0,
      duration: TIMING.LAUNCH_FADE_OUT,
      useNativeDriver: true,
    }).start(() => setIsDismissed(true));
  }, [isLaunching, isFading, opacity]);

  if (isDismissed) return null;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents={isFading ? 'none' : 'auto'}>
      <LaunchScreen />
    </Animated.View>
  );
}

export default function App() {
  return (
    <View style={styles.rootContainer}>
      <DataProvider>
        <NavigationContainer>
          <AppContent />
          <StatusBar style="light" />
        </NavigationContainer>
        <LaunchOverlay />
      </DataProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
});
