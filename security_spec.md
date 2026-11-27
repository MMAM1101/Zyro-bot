# Security Specification — Mirsah Firestore Rules

## 1. Data Invariants
1. Every document under `/users/{userId}` can only be read and modified by its owner (`request.auth.uid == userId`) or a verified admin.
2. Every guild under `/guilds/{guildId}` binds `ownerUid` immutably to its creator's verified UID and validates all configuration bounds.
3. Subcollections (`tickets`, `audit_logs`, `role_permissions`, `broadcasts`, `backups`, `error_logs`) verify parent ownership via `get()` on single-document operations and enforce `resource.data.ownerUid == request.auth.uid` on `list` queries without `get()`/`exists()` inside `list` blocks.
4. Closed tickets (`status == 'closed'`) cannot be updated by non-admins.
5. All timestamps (`createdAt`, `updatedAt`) must match `request.time`.

## 2. Adversarial Test Matrix (Dirty Dozen)
1. Unauthenticated read on `/guilds/{guildId}` -> Denied by `isSignedIn()`.
2. Unverified email write on `/guilds/{guildId}` -> Denied by `isVerified()`.
3. Spoofed `ownerUid` on guild creation -> Denied by `incoming().ownerUid == request.auth.uid`.
4. Shadow field injection (`isAdmin: true`) on `/users/{userId}` -> Denied by `hasOnly(...)`.
5. Oversized `guildId` (>128 chars) or invalid characters -> Denied by `isValidId()`.
6. Client-forged `createdAt` timestamp -> Denied by `incoming().createdAt == request.time`.
7. Updating immutable `ownerUid` or `guildId` -> Denied by immutability checks and `affectedKeys().hasOnly(...)`.
8. Unbounded array injection (`blockedWords` > 30 items) -> Denied by `.size() <= 30`.
9. Invalid enum value (`punishmentMode: 'nuke'`) -> Denied by `in ['warn', 'mute', 'kick', 'ban']`.
10. Updating a closed ticket as non-admin -> Denied by `existing().status != 'closed' || isAdmin()`.
11. Cross-tenant ticket creation under another user's guild -> Denied by `isGuildOwner(guildId)`.
12. Blanket `list` query without `ownerUid` filter -> Denied by `resource.data.ownerUid == request.auth.uid`.
