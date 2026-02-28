// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Socket.io Event Handler
// Real-time event streaming to frontend clients.
// ═══════════════════════════════════════════════════════════════

import type { Server as SocketServer, Socket } from 'socket.io';
import type { CosmeonEvent, ScenarioConfig } from '../../../shared/types.js';
import { runSimulation } from '../simulation/simulator.js';
import { getScenario, listScenarios } from '../simulation/scenarios.js';
import { Constellation } from '../orbital/constellation.js';
import { computeISLTopology } from '../network/isl-topology.js';
import { DEFAULT_CONSTELLATION, ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER } from '../config.js';

/**
 * Set up Socket.io event handlers for real-time simulation streaming.
 */
export function setupSocketHandlers(io: SocketServer): void {
  const constellation = new Constellation(DEFAULT_CONSTELLATION);

  io.on('connection', (socket: Socket) => {
    console.log(`Client connected: ${socket.id}`);

    // Send available scenarios on connect
    socket.emit('scenarios:list', listScenarios());

    // --- Scenario Selection ---
    socket.on('simulation:start', (data: { scenarioId: string; fileData?: Buffer; fileName?: string }) => {
      const scenario = getScenario(data.scenarioId);
      if (!scenario) {
        socket.emit('error', { message: `Unknown scenario: ${data.scenarioId}` });
        return;
      }

      const result = runSimulation(scenario, data.fileData, data.fileName);

      // Send constellation state
      socket.emit('cosmeon:constellation', {
        satellites: constellation.positionsAt(0),
        groundStation: {
          id: constellation.groundStation.id,
          position: constellation.groundStation.getPosition(),
        },
      });

      // Send full event batch for replay
      socket.emit('cosmeon:batch', {
        events: result.events,
        scenarioId: result.scenarioId,
        fileId: result.fileId,
        stats: result.stats,
        durationMs: result.durationMs,
      });
    });

    // --- Position Updates ---
    socket.on('simulation:tick', (data: { t: number }) => {
      const positions = constellation.positionsAt(data.t);
      socket.emit('cosmeon:positions', positions);
    });

    // --- Topology at time t ---
    socket.on('topology:request', (data: { t: number }) => {
      const links = computeISLTopology(
        constellation.satellites, data.t,
        ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER
      );
      const visibleSats = constellation.visibleSatellites(data.t).map((s) => s.id);

      socket.emit('cosmeon:topology', {
        t: data.t,
        links,
        visibleSats,
      });
    });

    // --- Failure Injection ---
    socket.on('failure:trigger', (data: { nodeIds: string[]; reason?: string }) => {
      constellation.failSatellites(data.nodeIds);

      socket.emit('cosmeon:event', {
        type: 'IMPACT',
        ts: Date.now(),
        event: data.reason || 'manual_failure',
        affectedSats: data.nodeIds,
        description: `${data.nodeIds.length} satellite(s) taken offline`,
      } as CosmeonEvent);

      // Broadcast updated topology
      const links = computeISLTopology(
        constellation.satellites, 0,
        ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER
      );
      socket.emit('cosmeon:topology', { t: 0, links, visibleSats: [] });
    });

    // --- Recovery ---
    socket.on('failure:recover', (data: { nodeIds: string[] }) => {
      constellation.recoverSatellites(data.nodeIds);
      socket.emit('cosmeon:event', {
        type: 'IMPACT',
        ts: Date.now(),
        event: 'recovery',
        affectedSats: data.nodeIds,
        description: `${data.nodeIds.length} satellite(s) recovered`,
      } as CosmeonEvent);
    });

    // --- Disconnect ---
    socket.on('disconnect', () => {
      console.log(`Client disconnected: ${socket.id}`);
    });
  });
}
