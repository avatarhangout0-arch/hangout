import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';

import { createProfile, DEFAULT_AVATAR_ID, DEFAULT_THEME_ID } from '../domain/avatar';
import {
  buyCoins,
  buyCosmetic,
  buyPriorityPass,
  createEconomy,
  sendGift,
  type EconomyState,
} from '../domain/economy';
import { accrueWithGuardrail, recordSession, seededSessions, unlockGuard, type VoiceSession } from '../domain/guardrails';
import {
  addReport,
  blockUser as addBlock,
  createReport as createReportRecord,
  unblockUser as removeBlock,
  type Report,
  type ReportReason,
} from '../domain/moderation';
import { DEFAULT_SAFETY, toggleSafety, type SafetySettings } from '../domain/safety';
import {
  acceptUnlockRequest,
  accrueMinutes,
  createTrustLedger,
  peerAccepts,
  requestUnlock,
  TRUST_PEERS,
  unlockStatus,
  type TrustLedger,
} from '../domain/trust';
import type { Profile } from '../domain/types';
import {
  load as loadPersisted,
  save as savePersisted,
  toPersisted,
  type KeyValueStore,
  type PersistedState,
} from './persistence';

export type Route = 'onboarding' | 'lobby' | 'room' | 'you' | 'match';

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
  economy: EconomyState;
  sessions: VoiceSession[];
  blocked: string[];
  reports: Report[];
  ageVerified: boolean;
  /** Short message shown once above the current screen's content. */
  notice: string | null;
}

const seededHistory = seededSessions(TRUST_PEERS);

const initialState: AppState = {
  route: 'onboarding',
  draft: { displayName: '', avatarId: DEFAULT_AVATAR_ID, themeId: DEFAULT_THEME_ID },
  profile: null,
  activeRoomId: null,
  trust: createTrustLedger(),
  safety: DEFAULT_SAFETY,
  economy: createEconomy(),
  sessions: seededHistory,
  blocked: [],
  reports: [],
  ageVerified: false,
  notice: null,
};

export type Action =
  | { type: 'hydrate'; persisted: PersistedState }
  | { type: 'age/confirm'; at: number }
  | { type: 'draft/name'; name: string }
  | { type: 'draft/avatar'; avatarId: string }
  | { type: 'draft/theme'; themeId: string }
  | { type: 'profile/verify'; voiceProfile: Profile['voiceProfile']; at: number }
  | { type: 'route/lobby' }
  | { type: 'route/room'; roomId: string }
  | { type: 'route/you' }
  | { type: 'route/match' }
  | { type: 'trust/accrue'; peerId: string; minutes: number; at: number }
  | { type: 'trust/request'; peerId: string }
  | { type: 'trust/accept'; peerId: string }
  | { type: 'trust/peer-accept'; peerId: string }
  | { type: 'safety/toggle'; key: keyof SafetySettings }
  | { type: 'coins/buy'; packId: string }
  | { type: 'gift/send'; giftId: string }
  | { type: 'cosmetic/buy'; cosmeticId: string }
  | { type: 'pass/buy'; now: number }
  | { type: 'block/add'; userId: string }
  | { type: 'block/remove'; userId: string }
  | { type: 'report/create'; targetId: string; reason: ReportReason; detail: string; at: number }
  | { type: 'notice/set'; message: string }
  | { type: 'notice/clear' };

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'hydrate': {
      const persisted = action.persisted;
      const ready = Boolean(persisted.profile) && persisted.ageVerified;
      return {
        ...state,
        profile: persisted.profile,
        trust: persisted.trust,
        safety: persisted.safety,
        economy: persisted.economy,
        blocked: persisted.blocked,
        sessions: persisted.sessions,
        ageVerified: persisted.ageVerified,
        route: ready ? 'lobby' : 'onboarding',
        notice: null,
      };
    }
    case 'age/confirm':
      return { ...state, ageVerified: true };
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
    case 'route/match':
      return { ...state, route: 'match', activeRoomId: null };
    case 'trust/accrue': {
      const decision = accrueWithGuardrail(state.sessions, action.peerId, action.minutes, action.at);
      if (!decision.allowed) return state;
      return {
        ...state,
        trust: accrueMinutes(state.trust, action.peerId, decision.granted),
        sessions: recordSession(state.sessions, {
          peerId: action.peerId,
          minutes: decision.granted,
          at: action.at,
        }),
      };
    }
    case 'trust/request': {
      const guard = unlockGuard(state.sessions, action.peerId);
      if (!guard.ok) return { ...state, notice: guard.message };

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
    case 'coins/buy': {
      const result = buyCoins(state.economy, action.packId);
      return { ...state, economy: result.economy, notice: result.message };
    }
    case 'gift/send': {
      const result = sendGift(state.economy, action.giftId);
      return { ...state, economy: result.economy, notice: result.message };
    }
    case 'cosmetic/buy': {
      const result = buyCosmetic(state.economy, action.cosmeticId);
      return { ...state, economy: result.economy, notice: result.message };
    }
    case 'pass/buy': {
      const result = buyPriorityPass(state.economy, action.now);
      return { ...state, economy: result.economy, notice: result.message };
    }
    case 'block/add': {
      const blocked = addBlock({ ids: state.blocked }, action.userId).ids;
      return { ...state, blocked, notice: 'Blocked. You will not see them in rooms again.' };
    }
    case 'block/remove': {
      const blocked = removeBlock({ ids: state.blocked }, action.userId).ids;
      return { ...state, blocked, notice: 'Unblocked.' };
    }
    case 'report/create': {
      const result = createReportRecord({
        id: `report-${action.at}`,
        reporterId: state.profile?.id ?? 'me',
        targetId: action.targetId,
        reason: action.reason,
        detail: action.detail,
        createdAt: action.at,
      });
      if (!result.ok || !result.report) {
        return { ...state, notice: result.message };
      }
      return { ...state, reports: addReport(state.reports, result.report), notice: result.message };
    }
    case 'notice/set':
      return { ...state, notice: action.message };
    case 'notice/clear':
      return { ...state, notice: null };
    default:
      return state;
  }
}

interface AppContextValue {
  state: AppState;
  hydrated: boolean;
  setName: (name: string) => void;
  setAvatar: (avatarId: string) => void;
  setTheme: (themeId: string) => void;
  completeVoiceCheck: (voiceProfile: Profile['voiceProfile']) => void;
  confirmAge: () => void;
  openRoom: (roomId: string) => void;
  openYou: () => void;
  openMatch: () => void;
  goBackToLobby: () => void;
  accrueTrust: (peerId: string, minutes: number, at: number) => void;
  requestTrust: (peerId: string) => void;
  acceptTrust: (peerId: string) => void;
  simulatePeerAccept: (peerId: string) => void;
  toggleSafetySetting: (key: keyof SafetySettings) => void;
  purchaseCoins: (packId: string) => void;
  purchaseGift: (giftId: string) => void;
  purchaseCosmetic: (cosmeticId: string) => void;
  purchasePriorityPass: () => void;
  blockPeer: (userId: string) => void;
  unblockPeer: (userId: string) => void;
  reportPeer: (targetId: string, reason: ReportReason, detail: string) => void;
  setNotice: (message: string) => void;
  clearNotice: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  children,
  storage,
}: {
  children: React.ReactNode;
  storage?: KeyValueStore;
}) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [hydrated, setHydrated] = useState(!storage);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!storage) return;
    let cancelled = false;

    void (async () => {
      const persisted = await loadPersisted(storage);
      if (cancelled) return;
      if (persisted) dispatch({ type: 'hydrate', persisted });
      setHydrated(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [storage]);

  useEffect(() => {
    if (!storage || !hydrated) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);

    saveTimer.current = setTimeout(() => {
      void savePersisted(storage, toPersisted(state));
    }, 400);

    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [state, storage, hydrated]);

  const setName = useCallback((name: string) => dispatch({ type: 'draft/name', name }), []);
  const setAvatar = useCallback((avatarId: string) => dispatch({ type: 'draft/avatar', avatarId }), []);
  const setTheme = useCallback((themeId: string) => dispatch({ type: 'draft/theme', themeId }), []);
  const completeVoiceCheck = useCallback(
    (voiceProfile: Profile['voiceProfile']) =>
      dispatch({ type: 'profile/verify', voiceProfile, at: Date.now() }),
    [],
  );
  const confirmAge = useCallback(() => dispatch({ type: 'age/confirm', at: Date.now() }), []);
  const openRoom = useCallback((roomId: string) => dispatch({ type: 'route/room', roomId }), []);
  const openYou = useCallback(() => dispatch({ type: 'route/you' }), []);
  const openMatch = useCallback(() => dispatch({ type: 'route/match' }), []);
  const goBackToLobby = useCallback(() => dispatch({ type: 'route/lobby' }), []);
  const accrueTrust = useCallback(
    (peerId: string, minutes: number, at: number) => dispatch({ type: 'trust/accrue', peerId, minutes, at }),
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
  const purchaseCoins = useCallback((packId: string) => dispatch({ type: 'coins/buy', packId }), []);
  const purchaseGift = useCallback((giftId: string) => dispatch({ type: 'gift/send', giftId }), []);
  const purchaseCosmetic = useCallback(
    (cosmeticId: string) => dispatch({ type: 'cosmetic/buy', cosmeticId }),
    [],
  );
  const purchasePriorityPass = useCallback(() => dispatch({ type: 'pass/buy', now: Date.now() }), []);
  const blockPeer = useCallback((userId: string) => dispatch({ type: 'block/add', userId }), []);
  const unblockPeer = useCallback((userId: string) => dispatch({ type: 'block/remove', userId }), []);
  const reportPeer = useCallback(
    (targetId: string, reason: ReportReason, detail: string) =>
      dispatch({ type: 'report/create', targetId, reason, detail, at: Date.now() }),
    [],
  );
  const setNotice = useCallback((message: string) => dispatch({ type: 'notice/set', message }), []);
  const clearNotice = useCallback(() => dispatch({ type: 'notice/clear' }), []);

  const value = useMemo(
    () => ({
      state,
      hydrated,
      setName,
      setAvatar,
      setTheme,
      completeVoiceCheck,
      confirmAge,
      openRoom,
      openYou,
      openMatch,
      goBackToLobby,
      accrueTrust,
      requestTrust,
      acceptTrust,
      simulatePeerAccept,
      toggleSafetySetting,
      purchaseCoins,
      purchaseGift,
      purchaseCosmetic,
      purchasePriorityPass,
      blockPeer,
      unblockPeer,
      reportPeer,
      setNotice,
      clearNotice,
    }),
    [
      state,
      hydrated,
      setName,
      setAvatar,
      setTheme,
      completeVoiceCheck,
      confirmAge,
      openRoom,
      openYou,
      openMatch,
      goBackToLobby,
      accrueTrust,
      requestTrust,
      acceptTrust,
      simulatePeerAccept,
      toggleSafetySetting,
      purchaseCoins,
      purchaseGift,
      purchaseCosmetic,
      purchasePriorityPass,
      blockPeer,
      unblockPeer,
      reportPeer,
      setNotice,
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
