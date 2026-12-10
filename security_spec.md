# Chasers Multiplayer Security Spec

## 1. Data Invariants
1. **UserProfile (`/users/{userId}`)**: Only the authenticated, email-verified owner (`request.auth.uid == userId`) can read or write their profile. `uid` is immutable and must match `request.auth.uid`.
2. **Room (`/rooms/{roomId}`)**: `roomId` must match `^[A-Z0-9]{4,12}$`. Only authenticated, email-verified users can create a room with themselves as `hostUid` and initial `status == 'waiting'`. Only the Host can change `mode`, `status`, `stormActive`, `stormRadius`, `winnerTeam`, `summaryText`, or `botCount`. Non-host participants joining/leaving can only update `playerCount` (bounded `1..maxPlayers`) via explicit join/leave transitions while `status == 'waiting'`, or delete is restricted to `hostUid`.
3. **RoomPlayer (`/rooms/{roomId}/players/{playerId}`)**:
   - Subcollection Master Gate checks parent `/rooms/{roomId}` exists via `get()`.
   - A human player can only create/update/delete their own document (`playerId == request.auth.uid` and `isBot == false` and `uid == request.auth.uid`).
   - Only the Room Host can create/update/delete `bot_*` documents (`isBot == true`), and only the Room Host can update authoritative match state fields (`role`, `frozen`, `freezeThawProgress`, `tagsLanded`, `rescuesMade`, `timeAsChaser`, `survivedSec`) on any player in the room.
4. **RoomEvent (`/rooms/{roomId}/events/{eventId}`)**: Participants of the room (`exists(/rooms/{roomId}/players/{request.auth.uid})`) can create events with `actorUid == request.auth.uid` and `createdAt == request.time`. Events are immutable (no updates/deletes except host cleanup).
5. **Strict Keys & Temporal Integrity**: Every `create` verifies `hasAll` + `hasOnly` and `createdAt == request.time`; every `update` verifies `affectedKeys().hasOnly(...)` and `updatedAt == request.time`.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read/write**: `request.auth == null` reading `/rooms/ABCD12`.
2. **Unverified email**: `request.auth.token.email_verified == false` creating `/rooms/ABCD12`.
3. **UID Spoofing on Room Create**: Setting `hostUid: "otherUser"` when `request.auth.uid == "attacker"`.
4. **Ghost Field Injection (Shadow Update)**: Sending `isAdmin: true` in `/users/{uid}` or `/rooms/{roomId}`.
5. **Path ID Poisoning**: Creating `/rooms/../../etc` or 1.5KB string room ID.
6. **Impersonating Another Player**: Writing `/rooms/{roomId}/players/victimUid` as `"attacker"` when not host.
7. **Non-Host Hijacking Match State**: Non-host updating `status: "ended"` or `winnerTeam: "Attacker"` on `/rooms/{roomId}`.
8. **Player Teleporting / Spoofing Opponent Role**: Non-host updating another player's `role` or `frozen: true`.
9. **Client Timestamp Forgery**: Sending `updatedAt` in the past instead of `request.time`.
10. **Oversized String DoS**: Sending a 500-char `name` or `summaryText`.
11. **Terminal State Mutation**: Modifying `mode` or `hostUid` after creation, or mutating room fields after `status == 'ended'` (except host resetting to `'waiting'` for a rematch? Wait: to satisfy strict terminal state locking OR support rematch: create a new room on rematch or allow host to reset from `'ended'`? Wait: Terminal State Locking pillar states: prevent updates once status reaches a terminal value like `'ended'`! Let's enforce Terminal State Locking on `'ended'` and have Play Again create a fresh room OR reset via a new room code—even cleaner and 100% compliant with Pillar 6!).
12. **Blanket List Query Scraping**: Listing `/users` without owning the doc (banned completely: `allow list: if false` on `/users`).
