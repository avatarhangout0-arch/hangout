import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { LobbyScreen } from './screens/LobbyScreen';
import { MatchScreen } from './screens/MatchScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { RoomScreen } from './screens/RoomScreen';
import { YouScreen } from './screens/YouScreen';
import { AppProvider, useApp } from './state/store';
import { colors } from './theme/tokens';

function Router() {
  const { state } = useApp();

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
    <AppProvider>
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
});
