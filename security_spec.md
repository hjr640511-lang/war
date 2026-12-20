# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity Integrity**: A player can only create or modify their own `/players/{playerId}` document (`playerId == request.auth.uid` and `incoming().uid == request.auth.uid`). No PII (email, phone, address) is stored in `/players`.
2. **Verified Writes**: All write operations require an authenticated user with `request.auth.token.email_verified == true`.
3. **Immutable Audit Trail**: `/battle_reports/{reportId}` documents are append-only; `attackerUid` must equal `request.auth.uid`, `createdAt == request.time`, and updates/deletes are permanently denied.
4. **Master Gate on Subcollections**:
   - `/alliances/{allianceId}/members/{memberId}` requires the parent alliance to exist, and member writes are restricted to the user joining/leaving (`memberId == request.auth.uid`) or the alliance leader removing a member.
   - `/campaigns/{campaignId}/pledges/{pledgeId}` requires the parent campaign to exist and be in `status == 'rallying'`, and the pledger must be a verified member of the parent campaign's alliance (`exists(/databases/$(database)/documents/alliances/$(campaign.allianceId)/members/$(request.auth.uid))`).
5. **Terminal State Locking**: Once a `/campaigns/{campaignId}` document reaches `status == 'completed'` or `status == 'cancelled'`, no further updates are permitted.
6. **Bounded & Strict Schema**: Every string has a strict `.size()` bound, every ID matches `^[a-zA-Z0-9_\-]+$`, every numeric field is bounded to prevent overflow/negative exploits, and every create/update strictly enforces `hasAll` / `hasOnly` / `affectedKeys().hasOnly(...)`.
7. **Secure List Queries**: Every `allow list` rule explicitly evaluates `resource.data.visibility == 'public'` instead of blanket `isSignedIn()`.
8. **Scoped Chat**: Faction chat is readable and writable only by verified commanders of that faction. Alliance chat is readable and writable only by current members of that alliance. Chat messages are append-only, sender identity must match the signed-in player document, and text is limited to 160 characters.
8. **Shared Battlefield Clock**: `/world_clock/ai` can advance only once every 6 seconds, and `/ai_commanders/{id}` accepts only `ai_` commander documents written by a verified user.
9. **Alliance Succession**: A leader who leaves while members remain must transfer `leaderUid` to an existing member in the same update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Player Create**: Adding `isAdmin: true` to `/players/{uid}`. Must fail via `hasOnly`.
2. **Identity Spoofing on Player Create**: Creating `/players/otherUid` while authenticated as `uidA`. Must fail via `playerId == request.auth.uid`.
3. **Unverified Email Write**: Attempting any create/update with `email_verified: false`. Must fail via `isVerifiedUser()`.
4. **Negative Resource / Overflow Exploit**: Setting `gold: -500` or `controlHp: 999999` on territory/player. Must fail numeric bounds.
5. **ID Poisoning**: Creating `/alliances/bad$id!!with..invalid` or a 200-char ID. Must fail `isValidId()`.
6. **Client Timestamp Forgery**: Creating a `/battle_reports/{id}` with a client-supplied `createdAt` not equal to `request.time`. Must fail temporal integrity check.
7. **Battle Report Tampering**: Updating or deleting an existing `/battle_reports/{id}`. Must fail (`allow update, delete: if false`).
8. **Immutable Field Mutation**: Changing `originalFaction` on `/territories/{id}` or `createdAt`/`uid` on `/players/{uid}`. Must fail immutability check.
9. **Terminal Campaign Mutation**: Updating a `/campaigns/{id}` whose existing `status` is `'completed'`. Must fail terminal state lock.
10. **Non-Member Campaign Launch**: Creating a `/campaigns/{id}` for an alliance the user does not belong to. Must fail parent alliance membership `exists()` check.
11. **Non-Member Pledge Injection**: Creating `/campaigns/{id}/pledges/{uid}` when not a member of the campaign's alliance. Must fail Master Gate `get()`/`exists()` check.
12. **Blanket List Scraping Non-Public Docs**: Listing `/players` without matching `visibility == 'public'`. Must fail `resource.data.visibility == 'public'`.
