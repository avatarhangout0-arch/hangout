import React, { createContext, useCallback, useContext, useMemo, useReducer } from 'react';

import { createProfile, DEFAULT_AVATAR_ID, DEFAULT_THEME_ID } from '../domain/avatar';
import { DEFAULT_SAFETY, toggleSafety, type SafetySettings } from '../domain/safety';
import {
  acceptUnlockRequest,
  accrueMinutes,
  createTrustLedger,
  peerAccepts,
  requestUnlock,
  unlockStatus,
  type TrustLedger,
} from '../domain/trust';
import type { Profile } from '../domain/types';

export type Route = 'onboarding' | 'lobby' | 'room' | 'you';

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
  trust: TrustLedger;
  safety: SafetySettings;
  /** Short message shown once above the trust list. */
  notice: string | null;
}

const initialState: AppState = {
  route: 'onboarding',
  draft: { displayName: '', avatarId: DEFAULT_AVATAR_ID, themeId: DEFAULT_THEME_ID },
  profile: null,
  activeRoomId: null,
  trust: createTrustLedger(),
  safety: DEFAULT_SAFETY,
  notice: null,
};

export type Action =
  | { type: 'draft/name'; name: string }
  | { type: 'draft/avatar'; avatarId: string }
  | { type: 'draft/theme'; themeId: string }
  | { type: 'profile/verify'; voiceProfile: Profile['voiceProfile']; at: number }
  | { type: 'route/lobby' }
  | { type: 'route/room'; roomId: string }
  | { type: 'route/you' }
  | { type: 'trust/accrue'; peerId: string; minutes: number }
  | { type: 'trust/request'; peerId: string }
  | { type: 'trust/accept'; peerId: string }
  | { type: 'trust/peer-accept'; peerId: string }
  | { type: 'safety/toggle'; key: keyof SafetySettings }
  | { type: 'notice/clear' };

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
    case 'route/you':
      return { ...state, route: 'you', activeRoomId: null };
    case 'trust/accrue':
      return {
        ...state,
        trust: accrueMinutes(state.trust, action.peerId, action.minutes),
      };
    case 'trust/request': {
      const attempt = requestUnlock(state.trust, action.peerId);
      return { ...state, trust: attempt.ledger, notice: attempt.message };
    }
    case 'trust/accept': {
      const attempt = acceptUnlockRequest(state.trust, action.peerId);
      return { ...state, trust: attempt.ledger, notice: attempt.message };
    }
    case 'trust/peer-accept': {
      if (unlockStatus(state.trust, action.peerId) !== 'me-waiting') return state;
      return {
        ...state,
        trust: peerAccepts(state.trust, action.peerId),
        notice: 'They agreed. Photos and handles are unlocked.',
      };
    }
    case 'safety/toggle':
      return { ...state, safety: toggleSafety(state.safety, action.key) };
    case 'notice/clear':
      return { ...state, notice: null };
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
  openYou: () => void;
  goBackToLobby: () => void;
  accrueTrust: (peerId: string, minutes: number) => void;
  requestTrust: (peerId: string) => void;
  acceptTrust: (peerId: string) => void;
  simulatePeerAccept: (peerId: string) => void;
  toggleSafetySetting: (key: keyof SafetySettings) => void;
  clearNotice: () => void;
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
  const openYou = useCallback(() => dispatch({ type: 'route/you' }), []);
  const goBackToLobby = useCallback(() => dispatch({ type: 'route/lobby' }), []);
  const accrueTrust = useCallback(
    (peerId: string, minutes: number) => dispatch({ type: 'trust/accrue', peerId, minutes }),
    [],
  );
  const requestTrust = useCallback((peerId: string) => dispatch({ type: 'trust/request', peerId }), []);
  const acceptTrust = useCallback((peerId: string) => dispatch({ type: 'trust/accept', peerId }), []);
  const simulatePeerAccept = useCallback(
    (peerId: string) => dispatch({ type: 'trust/peer-accept', peerId }),
    [],
  );
  const toggleSafetySetting = useCallback(
    (key: keyof SafetySettings) => dispatch({ type: 'safety/toggle', key }),
    [],
  );
  const clearNotice = useCallback(() => dispatch({ type: 'notice/clear' }), []);

  const value = useMemo(
    () => ({
      state,
      setName,
      setAvatar,
      setTheme,
      completeVoiceCheck,
      openRoom,
      openYou,
      goBackToLobby,
      accrueTrust,
      requestTrust,
      acceptTrust,
      simulatePeerAccept,
      toggleSafetySetting,
      clearNotice,
    }),
    [
      state,
      setName,
      setAvatar,
      setTheme,
      completeVoiceCheck,
      openRoom,
      openYou,
      goBackToLobby,
      accrueTrust,
      requestTrust,
      acceptTrust,
      simulatePeerAccept,
      toggleSafetySetting,
      clearNotice,
    ],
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
