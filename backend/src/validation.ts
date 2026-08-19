import type { Response } from 'express';
import { z } from 'zod';

export function validateBody<T>(
  schema: z.ZodType<T>,
  body: unknown,
  res: Response,
  options: { details?: boolean } = {},
): T | undefined {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const response: { error: string; details?: z.ZodIssue[] } = {
      error: 'Invalid input',
    };
    if (options.details !== false) response.details = parsed.error.issues;
    res.status(400).json(response);
    return undefined;
  }
  return parsed.data;
}
