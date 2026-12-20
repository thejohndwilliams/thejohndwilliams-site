import type { RunStatus } from './types';

export interface StatusInput {
  killSwitchOff: boolean;
  providerErrors: number;
  timeouts: number;
  capStop: boolean;
  missingChunk: boolean;
  itemsNotRun: number;
  started: boolean;
  finished: boolean;
}

/** Phase 1 rule carried forward: a partial run is never labeled ok. */
export function deriveRunStatus(input: StatusInput): RunStatus {
  if (input.killSwitchOff) return 'skipped';
  if (!input.started) return 'failed';
  if (
    input.providerErrors > 0 ||
    input.timeouts > 0 ||
    input.capStop ||
    input.missingChunk ||
    input.itemsNotRun > 0 ||
    !input.finished
  ) {
    return 'partial';
  }
  return 'ok';
}

export function killSwitchOn(evalsEnabledVar: string | undefined, controlValue: string | number | null): boolean {
  const controlOn = controlValue === 1 || controlValue === '1';
  return evalsEnabledVar === 'true' && controlOn;
}
