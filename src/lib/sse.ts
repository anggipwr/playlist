// SSE manager — per-room channels for multi-room support
type SSEClient = {
  id: string;
  controller: ReadableStreamDefaultController;
};

// Keyed by roomId: each room has its own list of connected clients
const rooms = new Map<string, SSEClient[]>();

function getClients(roomId: string): SSEClient[] {
  if (!rooms.has(roomId)) rooms.set(roomId, []);
  return rooms.get(roomId)!;
}

export function addClient(roomId: string, controller: ReadableStreamDefaultController): string {
  const id = crypto.randomUUID();
  getClients(roomId).push({ id, controller });
  return id;
}

export function removeClient(roomId: string, id: string): void {
  const clients = rooms.get(roomId);
  if (!clients) return;
  const idx = clients.findIndex((c) => c.id === id);
  if (idx !== -1) clients.splice(idx, 1);
  // Clean up empty room entries
  if (clients.length === 0) rooms.delete(roomId);
}

export function broadcast(roomId: string, event: string, data: unknown): void {
  const clients = rooms.get(roomId);
  if (!clients || clients.length === 0) return;

  const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  const encoder = new TextEncoder();
  const encoded = encoder.encode(message);

  for (const client of [...clients]) {
    try {
      client.controller.enqueue(encoded);
    } catch {
      removeClient(roomId, client.id);
    }
  }
}
