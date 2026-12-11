import { z } from 'zod';

/**
 * Dofus 3 servers. Ids are the ones used by Huzounet's market API, kept as our canonical ids.
 * The game type of each server is not known yet (hypothesis H-SRV-01: all "classic").
 */
export const SERVERS = [
  { id: 295, name: 'Draconiros' },
  { id: 351, name: 'Brial' },
  { id: 353, name: 'Dakal' },
  { id: 294, name: 'Hell Mina' },
  { id: 291, name: 'Imagiro' },
  { id: 355, name: 'Kourial' },
  { id: 354, name: 'Mikhal' },
  { id: 50, name: 'Ombre' },
  { id: 292, name: 'Orukam' },
  { id: 350, name: 'Rafal' },
  { id: 352, name: 'Salar' },
  { id: 290, name: 'Tal Kasha' },
  { id: 293, name: 'Tylezia' },
] as const;

export type Server = (typeof SERVERS)[number];
export type ServerId = Server['id'];

export const DEFAULT_SERVER_ID: ServerId = 295;

const serverIds = SERVERS.map((s) => s.id) as [ServerId, ...ServerId[]];

export const ServerIdSchema = z.union(
  serverIds.map((id) => z.literal(id)) as [
    z.ZodLiteral<ServerId>,
    z.ZodLiteral<ServerId>,
    ...z.ZodLiteral<ServerId>[],
  ],
);

export function serverById(id: ServerId): Server {
  const server = SERVERS.find((s) => s.id === id);
  if (!server) throw new Error(`Unknown server id ${id}`);
  return server;
}
