export const row = {
  id: "example-chat",
  created: 1700000000,
  agentro: {
    display_name: "Example",
    creator: "Example",
    modality: "text",
    context_length: 1048576,
    max_output_tokens: 384000,
    input_modalities: ["text", "image", "file"],
    output_modalities: ["text"],
    supported_features: ["streaming", "tools", "reasoning"],
    zdr_available: true,
    pricing: {
      currency: "IRT",
      unit: "per_1m_tokens",
      alternate: { currency: "USD", input: 1.234567, output: 2, cache_read: 0.000001, cache_write: 0.02 },
      input_toman: 1500,
      output_toman: 3000,
      cache_read_toman: 35,
      best_discount_pct: 72,
    },
  },
}
export const metrics = {
  slug: row.id,
  supported_parameters: ["reasoning_effort", "max_completion_tokens"],
  ttft_p50_ms: 321,
}
export const balance = {
  currency: "IRT",
  available_toman: 1200,
  balance_toman: 1400,
  reserved_toman: 200,
  spent_toman: 30,
  spend_limit_toman: 1000,
}
