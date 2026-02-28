// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — API Smoke Test
// Tests the full REST API: upload → list → download → failure → recovery
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import cors from 'cors';
import apiRoutes, { resetRoutes } from '../src/api/routes.js';
import { closeDatabase } from '../src/db/database.js';
import type { Server } from 'http';
import fs from 'fs';

let server: Server;
const PORT = 3099; // Use non-conflicting port for tests
const BASE = `http://localhost:${PORT}/api`;

beforeAll(async () => {
  // Reset module state for fresh initialization
  closeDatabase();
  resetRoutes();

  // Clean up any existing DB and storage from previous runs
  try {
    const dbPath = './data/cosmeon.db';
    for (const f of [dbPath, dbPath + '-wal', dbPath + '-shm']) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  } catch { /* ignore - may be locked by another process */ }
  try {
    const storageDir = './data/storage';
    if (fs.existsSync(storageDir)) fs.rmSync(storageDir, { recursive: true });
  } catch { /* ignore */ }

  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use('/api', apiRoutes);

  await new Promise<void>((resolve) => {
    server = app.listen(PORT, resolve);
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  closeDatabase();
  // Clean up storage
  try {
    const storageDir = './data/storage';
    if (fs.existsSync(storageDir)) fs.rmSync(storageDir, { recursive: true });
  } catch { /* ignore */ }
});

describe('API Smoke Tests', () => {
  let fileId: string;

  it('GET /api/health should return ok', async () => {
    const res = await fetch(`${BASE}/health`);
    const data = await res.json();
    expect(data.status).toBe('ok');
  });

  it('GET /api/nodes should return 6 satellites', async () => {
    const res = await fetch(`${BASE}/nodes`);
    const nodes = await res.json();
    expect(nodes).toHaveLength(6);
    expect(nodes[0].status).toBe('online');
  });

  it('POST /api/upload should store a file', async () => {
    const content = 'Hello from COSMEON FS-LITE API smoke test!';
    const blob = new Blob([content], { type: 'text/plain' });
    const form = new FormData();
    form.append('file', blob, 'smoke-test.txt');

    const res = await fetch(`${BASE}/upload`, { method: 'POST', body: form });
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.fileId).toHaveLength(64);
    expect(data.totalShards).toBe(6);
    expect(data.events.length).toBeGreaterThan(0);

    fileId = data.fileId;
  });

  it('GET /api/files should list the uploaded file', async () => {
    const res = await fetch(`${BASE}/files`);
    const files = await res.json();
    expect(files.length).toBeGreaterThanOrEqual(1);
    expect(files.some((f: any) => f.id === fileId)).toBe(true);
  });

  it('GET /api/files/:fileId should return file details', async () => {
    const res = await fetch(`${BASE}/files/${fileId}`);
    const data = await res.json();
    expect(data.file).toBeDefined();
    expect(data.chunks).toHaveLength(6);
    expect(data.locations).toHaveLength(6);
  });

  it('GET /api/download/:fileId should return original content', async () => {
    const res = await fetch(`${BASE}/download/${fileId}`);
    expect(res.status).toBe(200);

    const buffer = Buffer.from(await res.arrayBuffer());
    const content = buffer.toString('utf-8');
    expect(content).toBe('Hello from COSMEON FS-LITE API smoke test!');
  });

  it('POST /api/simulate/failure should take satellites offline', async () => {
    const res = await fetch(`${BASE}/simulate/failure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeIds: ['sat-p0-0', 'sat-p0-1'], reason: 'solar_flare' }),
    });
    const data = await res.json();
    expect(data.affected).toContain('sat-p0-0');
    expect(data.event.type).toBe('IMPACT');
  });

  it('GET /api/download/:fileId should STILL work after 2 failures (erasure coding)', async () => {
    const res = await fetch(`${BASE}/download/${fileId}`);
    expect(res.status).toBe(200);

    const buffer = Buffer.from(await res.arrayBuffer());
    expect(buffer.toString('utf-8')).toBe('Hello from COSMEON FS-LITE API smoke test!');
  });

  it('POST /api/simulate/recover should bring satellites back', async () => {
    // Re-fail nodes first (download resets all nodes online)
    await fetch(`${BASE}/simulate/failure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeIds: ['sat-p0-0', 'sat-p0-1'], reason: 'test' }),
    });

    const res = await fetch(`${BASE}/simulate/recover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeIds: ['sat-p0-0', 'sat-p0-1'] }),
    });
    const data = await res.json();
    expect(data.recovered).toContain('sat-p0-0');
  });
});
