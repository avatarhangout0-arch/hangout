import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { LobbyScreen } from './screens/LobbyScreen';
import { MatchScreen } from './screens/MatchScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { RoomScreen } from './screens/RoomScreen';
import { YouScreen } from './screens/YouScreen';
import { asyncStorage } from './state/deviceStorage';
import { AppProvider, useApp } from './state/store';
import { colors } from './theme/tokens';

function Router() {
  const { state, hydrated } = useApp();

  if (!hydrated) {
    return (
      <View style={[styles.root, styles.loading]}>
        <StatusBar style="light" />
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      {state.route === 'onboarding' ? <OnboardingScreen /> : null}
      {state.route === 'lobby' ? <LobbyScreen /> : null}
      {state.route === 'room' ? <RoomScreen /> : null}
      {state.route === 'you' ? <YouScreen /> : null}
      {state.route === 'match' ? <MatchScreen /> : null}
    </View>
  );
}

export default function App() {
  return (
    <AppProvider storage={asyncStorage}>
      <Router />
    </AppProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    ...Platform.select({
      web: { minHeight: '100vh' as unknown as number },
      default: {},
    }),
  },
  loading: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
