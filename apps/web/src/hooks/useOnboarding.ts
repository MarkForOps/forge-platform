/**
 * useOnboarding — Spec 31 (Designer Onboarding)
 *
 * Tracks which onboarding step the designer is on.
 * State persists in localStorage so it survives page refreshes.
 */
import { useState } from "react";

const ONBOARDING_KEY = "forge_onboarding_v1";

export type OnboardingStep =
  | "welcome"
  | "describe-game"
  | "choose-genre"
  | "add-art"
  | "first-build"
  | "play-test"
  | "complete";

interface OnboardingState {
  started:        boolean;
  currentStep:    OnboardingStep;
  completedSteps: OnboardingStep[];
  skipped:        boolean;
  startedAt:      string;
}

function defaultState(): OnboardingState {
  return {
    started:        false,
    currentStep:    "welcome",
    completedSteps: [],
    skipped:        false,
    startedAt:      new Date().toISOString(),
  };
}

function loadState(): OnboardingState {
  try {
    const stored = localStorage.getItem(ONBOARDING_KEY);
    return stored ? { ...defaultState(), ...JSON.parse(stored) } : defaultState();
  } catch {
    return defaultState();
  }
}

function saveState(s: OnboardingState) {
  try { localStorage.setItem(ONBOARDING_KEY, JSON.stringify(s)); } catch {}
}

export function useOnboarding() {
  const [state, setState] = useState<OnboardingState>(loadState);

  function advance(step: OnboardingStep) {
    const next: OnboardingState = {
      ...state,
      started:        true,
      currentStep:    step,
      completedSteps: [...state.completedSteps, state.currentStep],
    };
    setState(next);
    saveState(next);
  }

  function skip() {
    const next = { ...state, skipped: true };
    setState(next);
    saveState(next);
  }

  function complete() {
    advance("complete");
  }

  function reset() {
    const next = defaultState();
    setState(next);
    saveState(next);
  }

  const isComplete  = state.currentStep === "complete" || state.skipped;
  const isFirstVisit = !state.started && !state.skipped;

  return { state, advance, skip, complete, reset, isComplete, isFirstVisit };
}
