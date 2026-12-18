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
import { markLaunchFading, useChartReady, useLaunchNumber } from './src/utils/launchGate';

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
          backgroundColor: theme.colors.tabBar,
          borderTopWidth: 0.5,
          borderTopColor: theme.colors.hairline,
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

// The longest the launch screen waits for the chart's first data before showing the app anyway
const CHART_WAIT_LIMIT_MS = 2500;

// Covers the app with LaunchScreen during the first launch only: while checking auth, while an
// authenticated live session loads its first positions (success or error), and, when the app opens on
// its tabs, until the Portfolio chart has its first range (capped), so the app appears with its line
// drawing in rather than an empty chart. The welcome path never waits for the chart. Once faded it
// unmounts; later loads and refreshes use each screen's own loading state. A sign-in starts a new launch, which
// remounts the overlay to cover the app until the new chart is ready (capped the same way); so does entering as a guest.
function LaunchOverlay({ isRelaunch }: { isRelaunch: boolean }) {
  const { isCheckingAuth, isLoading, positions, hasCompletedOnboarding } = useData();
  const chartReady = useChartReady();
  const [chartWaitOver, setChartWaitOver] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setChartWaitOver(true), CHART_WAIT_LIMIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const waitingForChart = (isRelaunch || hasCompletedOnboarding) && !chartReady && !chartWaitOver;
  const isLaunching = isCheckingAuth || (isLoading && positions.length === 0) || waitingForChart;

  const [isDismissed, setIsDismissed] = useState(false);
  const [isFading, setIsFading] = useState(false);
  const opacity = useRef(new Animated.Value(1)).current;

  // Fade out over the already-rendered app the first time it becomes ready
  useEffect(() => {
    if (isLaunching || isFading) return;
    setIsFading(true);
    markLaunchFading();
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

function LaunchOverlayHost() {
  const launch = useLaunchNumber();
  return <LaunchOverlay key={launch} isRelaunch={launch > 0} />;
}

export default function App() {
  return (
    <View style={styles.rootContainer}>
      <DataProvider>
        <NavigationContainer>
          <AppContent />
          <StatusBar style="light" />
        </NavigationContainer>
        <LaunchOverlayHost />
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
