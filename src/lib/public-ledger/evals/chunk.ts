/** Workers Free allows 50 external subrequests per invocation. Leave headroom for one retry. */
export const EXTERNAL_SUBREQUEST_BUDGET = 48;
export const CHUNK_COUNT = 5;
export const MAX_CALLS_PER_CHUNK = 40;

export function planChunks(totalCalls: number, chunkCount = CHUNK_COUNT): number[] {
  const sizes = Array.from({ length: chunkCount }, () => 0);
  for (let i = 0; i < totalCalls; i += 1) {
    sizes[i % chunkCount] += 1;
  }
  return sizes;
}

export function chunkIndexForCall(callIndex: number, chunkCount = CHUNK_COUNT): number {
  return callIndex % chunkCount;
}
