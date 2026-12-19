import z from '@deepseek-ai/schemastery'

// A profile default, not a record of the conversations viewed on a device.
export const Config = z.object({
  defaultLimit: z.natural().min(1).max(20).default(5).volatile(),
})

export function apply() {}
