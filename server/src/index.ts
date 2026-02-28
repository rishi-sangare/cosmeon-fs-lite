// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Server Entry Point
// Express + Socket.io for REST API and real-time event streaming.
// ═══════════════════════════════════════════════════════════════

import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server as SocketServer } from 'socket.io';
import { SERVER_PORT } from './config.js';
import apiRoutes from './api/routes.js';
import { setupSocketHandlers } from './ws/socket-handler.js';

const app = express();
app.use(cors());
app.use(express.json());

// Mount API routes
app.use('/api', apiRoutes);

// Create HTTP server + Socket.io
const httpServer = createServer(app);
const io = new SocketServer(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Set up WebSocket handlers
setupSocketHandlers(io);

httpServer.listen(SERVER_PORT, () => {
  console.log(`COSMEON FS-LITE server running on http://localhost:${SERVER_PORT}`);
  console.log(`WebSocket ready on ws://localhost:${SERVER_PORT}`);
});

export { app, io };
