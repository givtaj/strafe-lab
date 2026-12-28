import { tracks } from '../src/race.js'
import { room } from '../server/room.js'
import { attach } from './ports.js'

const rooms = new Map([...tracks].map(([id, world]) => [id, room(world, () => crypto.randomUUID())]))
if ('onconnect' in self) {
  self.onconnect = event => attach(event.ports[0], rooms)
} else {
  // A dedicated worker still runs the entire course and bot in one tab.
  attach(self, rooms)
}
