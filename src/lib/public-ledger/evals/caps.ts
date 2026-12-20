export interface CapState {
  requests: number;
  tokens: number;
  requestCap: number;
  tokenCap: number;
}

export function capReached(state: CapState): boolean {
  return state.requests >= state.requestCap || state.tokens >= state.tokenCap;
}

export function canCall(state: CapState, estimatedTokens = 0): boolean {
  if (state.requests >= state.requestCap) return false;
  if (state.tokens >= state.tokenCap) return false;
  if (state.requests + 1 > state.requestCap) return false;
  if (state.tokens + estimatedTokens > state.tokenCap) return false;
  return true;
}

export function applyCall(state: CapState, tokens: number): CapState {
  return {
    ...state,
    requests: state.requests + 1,
    tokens: state.tokens + Math.max(0, tokens),
  };
}
