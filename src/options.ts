import { z } from "zod"

export const options = z.object({
  imageTools: z.boolean().optional(),
  mcp: z.boolean().optional(),
  routing: z.enum(["fastest", "balanced", "cheapest"]).optional(),
  minDiscount: z.int().min(0).max(100).default(0),
  zdr: z.boolean().default(false),
  maskSecrets: z.boolean().optional(),
  mediaMaxCostToman: z.int().positive().optional(),
  defaultModel: z.string().optional(),
  dailyLimitToman: z.int().positive().optional(),
  monthlyLimitToman: z.int().positive().optional(),
})
export type Options = z.infer<typeof options>
