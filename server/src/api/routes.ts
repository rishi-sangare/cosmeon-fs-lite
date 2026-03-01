// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — API Routes
// REST endpoints for file upload, download, listing, and nodes.
// ═══════════════════════════════════════════════════════════════

import { Router } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { uploadFile, downloadFile } from '../engine/pipeline.js';
import { getDatabase } from '../db/database.js';
import { createQueries } from '../db/queries.js';
import { seedConstellation } from '../db/seed.js';
import { Constellation } from '../orbital/constellation.js';
import { computeISLTopology } from '../network/isl-topology.js';
import { buildContactPlan } from '../network/contact-plan.js';
import { cgrRoute, buildContactIndex } from '../network/cgr-router.js';
import { DEFAULT_CONSTELLATION, STORAGE_ROOT, UPLOAD_MAX_SIZE, ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER } from '../config.js';
import { getScenario, listScenarios } from '../simulation/scenarios.js';
import { runSimulation } from '../simulation/simulator.js';

// --- Debug logging ---
const LOG_FILE = path.resolve('data/cosmeon-debug.log');
function log(msg: string) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try { fs.appendFileSync(LOG_FILE, line); } catch { /* ignore */ }
  console.log(msg);
}

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD_MAX_SIZE },
});

// Cached constellation and contact plan
let constellation: Constellation | null = null;
let cachedContacts: ReturnType<typeof buildContactPlan> | null = null;
let lastScenarioTime: number = 0;

// Initialize database on first request
let initialized = false;
function ensureInit() {
  if (!initialized) {
    const db = getDatabase();
    seedConstellation(db);
    constellation = new Constellation(DEFAULT_CONSTELLATION);
    cachedContacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER
    );
    initialized = true;
  }
}

/** Reset initialization state. Used by tests. */
export function resetRoutes(): void {
  initialized = false;
  constellation = null;
  cachedContacts = null;
  lastScenarioTime = 0;
}

// --- Health ---

router.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'cosmeon-fs-lite' });
});

// --- Upload ---

router.post('/upload', upload.single('file'), (req, res) => {
  try {
    ensureInit();
    const db = getDatabase();
    const queries = createQueries(db);

    if (!req.file) {
      res.status(400).json({ error: 'No file provided' });
      return;
    }

    // Read current node statuses from DB to respect scenario state
    const dbNodes = queries.getAllNodes.all() as { id: string; status: string }[];
    const dbStatusMap = new Map(dbNodes.map((n) => [n.id, n.status]));
    const satellites = DEFAULT_CONSTELLATION.satellites.map((sat) => ({
      ...sat,
      status: (dbStatusMap.get(sat.id) as 'online' | 'offline' | 'degraded') ?? sat.status,
    }));

    log(`[UPLOAD] File: ${req.file.originalname} (${req.file.buffer.length} bytes)`);
    log(`[UPLOAD] Node statuses: ${satellites.map(s => `${s.id}=${s.status}`).join(', ')}`);
    log(`[UPLOAD] Online nodes: ${satellites.filter(s => s.status === 'online').map(s => s.id).join(', ')}`);

    const result = uploadFile(
      req.file.buffer,
      req.file.originalname,
      satellites,
      queries,
      STORAGE_ROOT
    );

    // Log placement assignments
    const placeEvents = result.events.filter((e: any) => e.type === 'PLACE');
    log(`[UPLOAD] Placed ${placeEvents.length} shards: ${placeEvents.map((e: any) => `shard${e.chunkIndex}→${e.targetSat}`).join(', ')}`);

    res.json({
      fileId: result.fileId,
      merkleRoot: result.merkleRoot,
      chunkCount: result.chunkCount,
      totalShards: result.totalShards,
      events: result.events,
    });
  } catch (err: any) {
    console.error('Upload error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Download ---

router.get('/download/:fileId', (req, res) => {
  try {
    ensureInit();
    const db = getDatabase();
    const queries = createQueries(db);

    // Log node statuses at download time
    const dlNodes = queries.getAllNodes.all() as { id: string; status: string }[];
    log(`[DOWNLOAD] fileId=${req.params.fileId.slice(0,12)}...`);
    log(`[DOWNLOAD] Node statuses: ${dlNodes.map(n => `${n.id}=${n.status}`).join(', ')}`);

    const tNow = parseFloat(req.query.t as string) || lastScenarioTime;
    const result = downloadFile(req.params.fileId, queries, STORAGE_ROOT, {
      contacts: cachedContacts!,
      satellites: DEFAULT_CONSTELLATION.satellites,
      groundStationId: constellation!.groundStation.id,
      tNow,
    });

    // Get file metadata for content-type
    const file = queries.getFile.get(req.params.fileId) as any;
    const fileName = file?.original_name || 'download';

    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Download-Events', JSON.stringify(result.events.length));
    res.send(result.buffer);
  } catch (err: any) {
    console.error('Download error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Download simulation (events only, no binary) ---

router.get('/download/:fileId/simulate', (req, res) => {
  try {
    ensureInit();
    const db = getDatabase();
    const queries = createQueries(db);

    // Log node statuses at simulate time
    const simNodes = queries.getAllNodes.all() as { id: string; status: string }[];
    log(`[SIMULATE] fileId=${req.params.fileId.slice(0,12)}...`);
    log(`[SIMULATE] Node statuses: ${simNodes.map(n => `${n.id}=${n.status}`).join(', ')}`);

    const tNow = parseFloat(req.query.t as string) || lastScenarioTime;
    const result = downloadFile(req.params.fileId, queries, STORAGE_ROOT, {
      contacts: cachedContacts!,
      satellites: DEFAULT_CONSTELLATION.satellites,
      groundStationId: constellation!.groundStation.id,
      tNow,
    });

    res.json({
      fileId: req.params.fileId,
      events: result.events,
      chunkCount: result.events.filter((e: any) => e.type === 'CHUNK').length,
    });
  } catch (err: any) {
    console.error('Download simulation error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- File listing ---

router.get('/files', (_req, res) => {
  try {
    ensureInit();
    const db = getDatabase();
    const queries = createQueries(db);
    const files = queries.getAllFiles.all();
    res.json(files);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- File details ---

router.get('/files/:fileId', (req, res) => {
  try {
    ensureInit();
    const db = getDatabase();
    const queries = createQueries(db);

    const file = queries.getFile.get(req.params.fileId);
    if (!file) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    const chunks = queries.getChunksByFile.all(req.params.fileId);
    const locations = queries.getChunkLocations.all(req.params.fileId);

    res.json({ file, chunks, locations });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Node listing ---

router.get('/nodes', (_req, res) => {
  try {
    ensureInit();
    const db = getDatabase();
    const queries = createQueries(db);
    const nodes = queries.getAllNodes.all();
    res.json(nodes);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Node details ---

router.get('/nodes/:nodeId', (req, res) => {
  try {
    ensureInit();
    const db = getDatabase();
    const queries = createQueries(db);

    const node = queries.getNode.get(req.params.nodeId);
    if (!node) {
      res.status(404).json({ error: 'Node not found' });
      return;
    }

    const chunks = queries.getChunksByNode.all(req.params.nodeId);
    res.json({ node, chunks });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Simulate failure ---

router.post('/simulate/failure', (req, res) => {
  try {
    ensureInit();
    const db = getDatabase();
    const queries = createQueries(db);

    const { nodeIds, reason } = req.body as { nodeIds: string[]; reason?: string };
    if (!nodeIds || !Array.isArray(nodeIds)) {
      res.status(400).json({ error: 'nodeIds array required' });
      return;
    }

    const affected: string[] = [];
    for (const nodeId of nodeIds) {
      const node = queries.getNode.get(nodeId) as any;
      if (node && node.status === 'online') {
        queries.updateNodeStatus.run('offline', nodeId);
        affected.push(nodeId);
      }
    }

    res.json({
      affected,
      reason: reason || 'manual',
      event: {
        type: 'IMPACT',
        ts: Date.now(),
        event: reason || 'manual_failure',
        affectedSats: affected,
        description: `${affected.length} satellite(s) taken offline: ${reason || 'manual'}`,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Recover ---

router.post('/simulate/recover', (req, res) => {
  try {
    ensureInit();
    const db = getDatabase();
    const queries = createQueries(db);

    const { nodeIds } = req.body as { nodeIds: string[] };
    if (!nodeIds || !Array.isArray(nodeIds)) {
      res.status(400).json({ error: 'nodeIds array required' });
      return;
    }

    const recovered: string[] = [];
    for (const nodeId of nodeIds) {
      const node = queries.getNode.get(nodeId) as any;
      if (node && node.status !== 'online') {
        queries.updateNodeStatus.run('online', nodeId);
        recovered.push(nodeId);
      }
    }

    res.json({ recovered });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Scenarios ---

router.get('/scenarios', (_req, res) => {
  res.json(listScenarios());
});

// Apply a scenario (set constellation state)
router.post('/scenario/apply', (req, res) => {
  try {
    ensureInit();
    const db = getDatabase();
    const queries = createQueries(db);

    const scenarioId = req.body.scenarioId as string;
    if (!scenarioId) {
      res.status(400).json({ error: 'scenarioId field required' });
      return;
    }

    const scenario = getScenario(scenarioId);
    if (!scenario) {
      res.status(404).json({ error: `Unknown scenario: ${scenarioId}` });
      return;
    }

    // Recovery scenario: pick a random offline sat and bring it online
    if (scenario.isRecovery) {
      const allNodes = queries.getAllNodes.all() as { id: string; status: string }[];
      const offlineNodes = allNodes.filter(n => n.status === 'offline');
      if (offlineNodes.length === 0) {
        res.json({
          scenarioId: scenario.id,
          name: scenario.name,
          description: scenario.description,
          recoveredNode: null,
          message: 'No offline satellites to recover',
        });
        return;
      }
      const recovered = offlineNodes[Math.floor(Math.random() * offlineNodes.length)];
      queries.updateNodeStatus.run('online', recovered.id);
      log(`[SCENARIO] Recovery — brought ${recovered.id} back online`);

      const postNodes = queries.getAllNodes.all() as { id: string; status: string }[];
      log(`[SCENARIO] After recovery: ${postNodes.map(n => `${n.id}=${n.status}`).join(', ')}`);

      res.json({
        scenarioId: scenario.id,
        name: scenario.name,
        description: scenario.description,
        recoveredNode: recovered.id,
        event: {
          type: 'RECOVERY',
          ts: Date.now(),
          recoveredSat: recovered.id,
          description: `${recovered.id} has been recovered and is back online`,
        },
      });
      return;
    }

    // Reset all nodes online first
    queries.resetAllNodesOnline.run();
    log(`[SCENARIO] Applied ${scenarioId} — reset all nodes online`);

    // Apply failures
    const affectedNodes: string[] = [];
    for (const failure of scenario.failures) {
      for (const satId of failure.affectedSats) {
        queries.updateNodeStatus.run('offline', satId);
        affectedNodes.push(satId);
      }
    }

    // Record the failure time for download routing
    if (scenario.failures.length > 0) {
      lastScenarioTime = scenario.failures[scenario.failures.length - 1].ts + 10;
    } else {
      lastScenarioTime = 0;
    }

    // Verify DB state after scenario
    const postNodes = queries.getAllNodes.all() as { id: string; status: string }[];
    log(`[SCENARIO] After apply: ${postNodes.map(n => `${n.id}=${n.status}`).join(', ')}`);
    log(`[SCENARIO] Affected: ${affectedNodes.join(', ')}`);

    res.json({
      scenarioId: scenario.id,
      name: scenario.name,
      description: scenario.description,
      affectedNodes,
      failures: scenario.failures,
    });
  } catch (err: any) {
    console.error('Scenario apply error:', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/scenario', upload.single('file'), (req, res) => {
  try {
    ensureInit();
    const scenarioId = req.body.scenario || req.body.scenarioId;
    if (!scenarioId) {
      res.status(400).json({ error: 'scenario field required' });
      return;
    }

    const scenario = getScenario(scenarioId);
    if (!scenario) {
      res.status(404).json({ error: `Unknown scenario: ${scenarioId}` });
      return;
    }

    const fileBuffer = req.file?.buffer;
    const fileName = req.file?.originalname;

    const result = runSimulation(scenario, fileBuffer, fileName);

    res.json({
      scenarioId: result.scenarioId,
      fileId: result.fileId,
      events: result.events,
      stats: result.stats,
      durationMs: result.durationMs,
      constellation: constellation!.positionsAt(0),
    });
  } catch (err: any) {
    console.error('Scenario error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Topology ---

router.get('/topology', (req, res) => {
  try {
    ensureInit();
    const t = parseFloat(req.query.t as string) || 0;

    const links = computeISLTopology(
      constellation!.satellites, t,
      ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER
    );
    const positions = constellation!.positionsAt(t);
    const visibleSats = constellation!.visibleSatellites(t).map((s) => s.id);

    res.json({ t, links, positions, visibleSats });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Contact Plan ---

router.get('/contact-plan', (_req, res) => {
  try {
    ensureInit();
    res.json(cachedContacts);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- CGR Route ---

router.get('/route', (req, res) => {
  try {
    ensureInit();
    const source = (req.query.source as string) || constellation!.groundStation.id;
    const dest = req.query.dest as string;
    const t = parseFloat(req.query.t as string) || 0;

    if (!dest) {
      res.status(400).json({ error: 'dest query parameter required' });
      return;
    }

    const route = cgrRoute(source, dest, t, cachedContacts!);
    if (!route) {
      res.status(404).json({ error: 'No route found', source, dest, t });
      return;
    }

    res.json(route);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
