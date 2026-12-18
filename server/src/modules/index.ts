import type { FastifyInstance } from 'fastify';
import { orgRoutes } from './org.js';
import { adminRoutes } from './admin.js';
import { notificationRoutes } from './notifications.js';
import { intakeRoutes } from './intake.js';
import { dataRoutes } from './data.js';
import { intelligenceRoutes } from './intelligence.js';
import { aiRoutes } from './ai.js';
import { growthRoutes } from './growth.js';
import { teamRoutes } from './team.js';
import { integrationRoutes } from './integrations.js';
import { registerJobs } from '../jobs.js';
import { workspaceRoutes } from './workspace.js';

export function registerModules(app: FastifyInstance) {
  registerJobs();
  orgRoutes(app);
  adminRoutes(app);
  notificationRoutes(app);
  intakeRoutes(app);
  dataRoutes(app);
  intelligenceRoutes(app);
  aiRoutes(app);
  growthRoutes(app);
  teamRoutes(app);
  integrationRoutes(app);
  workspaceRoutes(app);
}
