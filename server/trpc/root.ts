import { createTRPCRouter } from './init';
import { studioRouter } from './routers/studio';

export const appRouter = createTRPCRouter({
  studio: studioRouter,
});

export type AppRouter = typeof appRouter;
