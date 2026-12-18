import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as AppleAuthentication from 'expo-apple-authentication';
import { theme } from '../styles/theme';
import { createStyles, getTextStyle } from '../styles/utils';
import { apiService } from '../services/api';
import { StorageService } from '../services/storage';

/**
 * WelcomeScreen - Initial onboarding screen for new users
 *
 * Allows users to either sign in with Apple for live data
 * or proceed to demo mode for exploration without authentication.
 */

// expo-apple-authentication rejects with this code when the user dismisses the Apple sheet
const APPLE_SIGN_IN_CANCELED = 'ERR_REQUEST_CANCELED';
const APPLE_BUTTON_HEIGHT = 50;

interface WelcomeScreenProps {
  onAuthenticationSuccess: () => void;
  onDemoMode: () => void;
}

export default function WelcomeScreen({ onAuthenticationSuccess, onDemoMode }: WelcomeScreenProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignInWithApple = async () => {
    setError(null);

    let identityToken: string | null;
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      });
      identityToken = credential.identityToken;
    } catch (signInError) {
      if ((signInError as { code?: string }).code !== APPLE_SIGN_IN_CANCELED) {
        console.error('Apple sign-in error:', signInError);
        setError("Couldn't sign in with Apple. Please try again.");
      }
      return;
    }

    if (!identityToken) {
      setError("Couldn't sign in with Apple. Please try again.");
      return;
    }

    setIsLoading(true);
    const result = await apiService.signInWithApple(identityToken);
    if (!result.success || !result.sessionKey) {
      setError(result.message || 'Sign in failed. Please try again.');
      setIsLoading(false);
      return;
    }

    // The session key replaces the old invite code as the stored API token
    await StorageService.storeApiKey(result.sessionKey);
    onAuthenticationSuccess();
    // Keep the loading state: it persists until this screen transitions away
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Welcome to Portfolio</Text>
          <Text style={styles.subtitle}>Sign in to see your portfolio</Text>
        </View>

        <View style={styles.form}>
          {isLoading ? (
            <ActivityIndicator style={styles.appleButton} color={theme.colors.foreground} />
          ) : (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={theme.borderRadius.md}
              style={styles.appleButton}
              onPress={handleSignInWithApple}
            />
          )}

          {error && (
            <Text style={styles.errorText}>{error}</Text>
          )}
        </View>

        <View style={styles.footer}>
          <Text style={styles.orText}>or</Text>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={onDemoMode}
            disabled={isLoading}
          >
            <Text style={styles.secondaryButtonText}>Try Demo Mode</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = createStyles({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: theme.spacing.xl,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: theme.spacing.xxxl,
  },
  title: {
    color: theme.colors.foreground,
    ...getTextStyle('xxxl', 'bold'),
    marginBottom: theme.spacing.md,
  },
  subtitle: {
    color: theme.colors.muted,
    ...getTextStyle('lg', 'normal'),
    textAlign: 'center',
  },
  form: {
    marginBottom: theme.spacing.xxxl,
  },
  appleButton: {
    height: APPLE_BUTTON_HEIGHT,
    width: '100%',
  },
  errorText: {
    color: theme.colors.destructive,
    ...getTextStyle('sm', 'normal'),
    marginTop: theme.spacing.lg,
    textAlign: 'center',
  },
  footer: {
    alignItems: 'center',
  },
  orText: {
    color: theme.colors.muted,
    ...getTextStyle('md', 'normal'),
    marginBottom: theme.spacing.lg,
  },
  secondaryButton: {
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
  },
  secondaryButtonText: {
    color: theme.colors.muted,
    ...getTextStyle('lg', 'normal'),
  },
});