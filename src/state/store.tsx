import React, { createContext, useCallback, useContext, useMemo, useReducer } from 'react';

import { createProfile, DEFAULT_AVATAR_ID, DEFAULT_THEME_ID } from '../domain/avatar';
import type { Profile } from '../domain/types';

export type Route = 'onboarding' | 'lobby' | 'room';

export interface Draft {
  displayName: string;
  avatarId: string;
  themeId: string;
}

export interface AppState {
  route: Route;
  draft: Draft;
  profile: Profile | null;
  activeRoomId: string | null;
}

const initialState: AppState = {
  route: 'onboarding',
  draft: { displayName: '', avatarId: DEFAULT_AVATAR_ID, themeId: DEFAULT_THEME_ID },
  profile: null,
  activeRoomId: null,
};

export type Action =
  | { type: 'draft/name'; name: string }
  | { type: 'draft/avatar'; avatarId: string }
  | { type: 'draft/theme'; themeId: string }
  | { type: 'profile/verify'; voiceProfile: Profile['voiceProfile']; at: number }
  | { type: 'route/lobby' }
  | { type: 'route/room'; roomId: string }
  | { type: 'route/back' };

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'draft/name':
      return { ...state, draft: { ...state.draft, displayName: action.name } };
    case 'draft/avatar':
      return { ...state, draft: { ...state.draft, avatarId: action.avatarId } };
    case 'draft/theme':
      return { ...state, draft: { ...state.draft, themeId: action.themeId } };
    case 'profile/verify': {
      if (state.profile) {
        return {
          ...state,
          profile: { ...state.profile, voiceProfile: action.voiceProfile, verifiedAt: action.at },
        };
      }
      const profile = createProfile({
        id: `local-${action.at}`,
        displayName: state.draft.displayName,
        avatarId: state.draft.avatarId,
        themeId: state.draft.themeId,
        voiceProfile: action.voiceProfile,
        verifiedAt: action.at,
      });
      return { ...state, profile, route: 'lobby' };
    }
    case 'route/lobby':
      return { ...state, route: 'lobby', activeRoomId: null };
    case 'route/room':
      return { ...state, route: 'room', activeRoomId: action.roomId };
    case 'route/back':
      return { ...state, route: 'lobby', activeRoomId: null };
    default:
      return state;
  }
}

interface AppContextValue {
  state: AppState;
  setName: (name: string) => void;
  setAvatar: (avatarId: string) => void;
  setTheme: (themeId: string) => void;
  completeVoiceCheck: (voiceProfile: Profile['voiceProfile']) => void;
  openRoom: (roomId: string) => void;
  goBackToLobby: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const setName = useCallback((name: string) => dispatch({ type: 'draft/name', name }), []);
  const setAvatar = useCallback((avatarId: string) => dispatch({ type: 'draft/avatar', avatarId }), []);
  const setTheme = useCallback((themeId: string) => dispatch({ type: 'draft/theme', themeId }), []);
  const completeVoiceCheck = useCallback(
    (voiceProfile: Profile['voiceProfile']) =>
      dispatch({ type: 'profile/verify', voiceProfile, at: Date.now() }),
    [],
  );
  const openRoom = useCallback((roomId: string) => dispatch({ type: 'route/room', roomId }), []);
  const goBackToLobby = useCallback(() => dispatch({ type: 'route/back' }), []);

  const value = useMemo(
    () => ({ state, setName, setAvatar, setTheme, completeVoiceCheck, openRoom, goBackToLobby }),
    [state, setName, setAvatar, setTheme, completeVoiceCheck, openRoom, goBackToLobby],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used inside <AppProvider>');
  }
  return context;
}
