# Krikbuzz Live API

See the root README for setup. API default: `http://localhost:7000`.

Native WebSocket:
`ws://localhost:7000/ws?matchId=demo&since=0`

The native endpoint replays persisted balls after the supplied sequence, then streams new deliveries. Socket.IO compatibility is retained for older frontend clients.
