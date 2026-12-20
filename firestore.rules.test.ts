/**
 * Security Rules Specification Verification Matrix (Dirty Dozen Adversarial Payloads)
 * Maps each attack vector from security_spec.md to its enforcing rule guard in firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  path: string;
  operation: 'create' | 'update' | 'delete' | 'list';
  payload: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
  enforcingGuard: string;
}

export const dirtyDozenCases: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Player Create',
    path: '/players/userA',
    operation: 'create',
    payload: { uid: 'userA', isAdmin: true, visibility: 'public' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGuard: 'isValidPlayer(incoming()) -> data.keys().hasOnly(...)',
  },
  {
    id: 2,
    name: 'Identity Spoofing on Player Create',
    path: '/players/userB',
    operation: 'create',
    payload: { uid: 'userB', displayName: 'Spoofer', visibility: 'public' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGuard: 'playerId == request.auth.uid && incoming().uid == request.auth.uid',
  },
  {
    id: 3,
    name: 'Unverified Email Write',
    path: '/players/userA',
    operation: 'create',
    payload: { uid: 'userA', email_verified: false },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGuard: 'isVerifiedUser() -> request.auth.token.email_verified == true',
  },
  {
    id: 4,
    name: 'Negative Resource or Overflow Exploit',
    path: '/players/userA',
    operation: 'update',
    payload: { gold: -500, gems: 999999999 },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGuard: 'isNonNegNumber(data.gold, 99999999) && isNonNegNumber(data.gems, 9999999)',
  },
  {
    id: 5,
    name: 'ID Poisoning on Alliance Create',
    path: '/alliances/bad$id!!invalid',
    operation: 'create',
    payload: { id: 'bad$id!!invalid', name: 'Bad' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGuard: 'isValidId(allianceId) -> matches("^[a-zA-Z0-9_\\\\-]+$")',
  },
  {
    id: 6,
    name: 'Client Timestamp Forgery on Battle Report',
    path: '/battle_reports/rep_1',
    operation: 'create',
    payload: { id: 'rep_1', createdAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGuard: 'incoming().createdAt == request.time',
  },
  {
    id: 7,
    name: 'Battle Report Tampering',
    path: '/battle_reports/rep_1',
    operation: 'update',
    payload: { damage: 99999 },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGuard: 'allow update, delete: if false',
  },
  {
    id: 8,
    name: 'Immutable originalFaction Mutation',
    path: '/territories/tw_taipei',
    operation: 'update',
    payload: { originalFaction: 'CN' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGuard: 'incoming().originalFaction == existing().originalFaction',
  },
  {
    id: 9,
    name: 'Terminal Campaign State Mutation',
    path: '/campaigns/camp_done',
    operation: 'update',
    payload: { status: 'rallying', rallyPower: 50000 },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGuard: 'existing().status == "rallying"',
  },
  {
    id: 10,
    name: 'Non-Member Campaign Launch',
    path: '/campaigns/camp_unauth',
    operation: 'create',
    payload: { id: 'camp_unauth', allianceId: 'ally_1', status: 'rallying' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGuard: 'exists(/databases/$(database)/documents/alliances/$(incoming().allianceId)/members/$(request.auth.uid))',
  },
  {
    id: 11,
    name: 'Non-Member Pledge Injection',
    path: '/campaigns/camp_1/pledges/outsider',
    operation: 'create',
    payload: { uid: 'outsider', allianceId: 'ally_1', powerContributed: 100 },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGuard: 'Master Gate get(campaign) + exists(alliance member)',
  },
  {
    id: 12,
    name: 'Blanket List Scraping Non-Public Docs',
    path: '/players',
    operation: 'list',
    payload: { visibility: 'private' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGuard: 'allow list: if existing().visibility == "public"',
  },
];
