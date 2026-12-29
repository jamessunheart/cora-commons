# One World: Enhanced Earth

One World is the shared game. Classic Earth, Enhanced Earth, and the Etheric Realm are its layers. The Legend of each member is their personal story inside it.

Classic Earth is real life as it is now. Enhanced Earth is what members and their AI avatars build together. The Etheric Realm is where Legends reside when they are not on a mission.

This app is an illustrative world view: a living globe, example members, Ghosts, Legends, and a personal Legend. Every point and credit is illustrative. The app asks for no email, no payment, and no personal record. It makes no real AI calls and sends no invitations on anyone's behalf.

Read [CHARTER.md](CHARTER.md) and [SIMULATION.md](SIMULATION.md). The charter is Draft v0.1, pending James's approval.

## Run locally

```bash
npm install
env -u DATABASE_URL npm run dev
```

Local development uses an on-disk PGlite database in `.pglite/`. The local viewer in `cursor/identity.dev.js` is invented and carries no email. Tests: `npm test`.
