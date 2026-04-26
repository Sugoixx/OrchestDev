import { Router } from 'express';
import type { Request, Response } from 'express';
import { AgentRunService } from '../../services/agent-run.service.js';

export function createAgentRunRoutes(service: AgentRunService): Router {
  const router = Router();

  // GET /api/agent-runs?jobId=<jobId>
  router.get('/', async (req: Request, res: Response) => {
    try {
      const raw = req.query.jobId;
      const jobId = Array.isArray(raw) ? raw[0] : (typeof raw === 'string' ? raw : undefined);
      if (typeof jobId === 'string' && jobId.trim()) {
        const runs = await service.getByJob(jobId.trim());
        return res.json({ agentRuns: runs });
      }
      return res.json({ agentRuns: [] });
    } catch (err) {
      console.error('Failed to list agent runs:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /api/agent-runs/:id
  router.get('/:id', async (req: Request, res: Response) => {
    try {
      const id = extractParam(req.params, 'id');
      if (!id) {
        return res.status(400).json({ error: 'id required' });
      }
      const run = await service.get(id);
      if (!run) {
        return res.status(404).json({ error: 'Agent run not found' });
      }
      return res.json({ agentRun: run });
    } catch (err) {
      console.error('Failed to get agent run:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}

function extractParam(params: { [key: string]: string | string[] }, key: string): string | undefined {
  const val = params[key];
  if (Array.isArray(val)) return val[0];
  return val;
}
