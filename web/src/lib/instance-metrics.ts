import type { InstanceMetrics, VllmStats } from '@/api/types'

/** vLLM-Omni output counters, or null when the instance reports neither. */
export function omniOutputs(
  v: Pick<VllmStats, 'images_generated_total' | 'audio_seconds_total'> | null | undefined,
): { images: number | null; audioSeconds: number | null } | null {
  const images = v?.images_generated_total ?? null
  const audioSeconds = v?.audio_seconds_total ?? null
  return images == null && audioSeconds == null ? null : { images, audioSeconds }
}

/** Whether any token-based value is reported (diffusion and TTS models report none). */
export function reportsTokens(m: InstanceMetrics): boolean {
  const v = m.vllm
  return [
    m.generation_tokens_per_s,
    m.prompt_tokens_per_s,
    m.mean_time_to_first_token_s,
    v?.prompt_tokens_total,
    v?.generation_tokens_total,
  ].some((x) => x != null)
}
