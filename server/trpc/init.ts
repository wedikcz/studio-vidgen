import { initTRPC } from '@trpc/server';
import superjson from 'superjson';
import { ZodError } from 'zod';

export interface TrpcContext {
  origin: string;
}

export function createTRPCContext(req?: Request): TrpcContext {
  let origin = 'http://localhost:3000';
  if (req) {
    try {
      const u = new URL(req.url);
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        origin = u.origin;
      }
    } catch {
      // Keep localhost fallback
    }
  }
  return { origin };
}

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError: error.cause instanceof ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

export const createTRPCRouter = t.router;
export const baseProcedure = t.procedure;
