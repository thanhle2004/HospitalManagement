# Indoor navigation integration readiness

## Observed hospital model

| Finding | Classification / source |
|---|---|
| Room identity is integer id plus unique roomNumber | VERIFIED (schema), `Backend/prisma/schema.prisma:417`; roomNumber is human-facing and mutable via administration, so external mapping should use a stable agreed identifier. |
| Room has name/type/status/sortOrder/average duration | VERIFIED (schema). No building, floor, map node, coordinate, accessibility or entrance fields. |
| Patient origin/location | VERIFIED (source search): no production patient position/movement model. Patient address is profile data, not indoor origin. Prior completed room is at most a last-known workflow location, not measured current position. |
| Movement | VERIFIED (source): simulation actor schedules WALK_COMPLETED at current simulation tick. Standalone prearrival research materializes check-in delays; neither establishes real coordinates or live tracking. |
| Assignment notification | VERIFIED: RoutingEngine emits visit.updated after assignment commit; patient detail API includes room id/number/name, and PWA polls it. Notification is invalidation, not a durable location stream. |
| Frontend map | VERIFIED route/dependency inventory: no map integration implemented. INFERRED: a patient detail component could host an adapter-provided view/link; embed permissions, CSP, identity handoff and mobile rendering remain UNKNOWN. |
| External project | UNKNOWN: no supplied code, API/schema, navigation algorithm, coordinate system, room mapping, authentication, service-level guarantees or positioning support. |

## Three separate capabilities

**A. Patient guidance** — prospective adapter resolves destination from assigned room, accepts an explicit origin (e.g. patient-selected entrance or last confirmed room), and returns guidance. It does not change assignment or EWT. Assignment changes should cancel stale guidance. This can be useful without any location tracking.

**B. Research travel-time estimates** — prospective estimator returns seconds, provenance and uncertainty for comparable origin/destination/accessibility assumptions. It supports isolated evaluation first. Production `routeNextForVisit` candidate construction and `RoutingCandidate` are possible extension boundaries, but external calls should not hold the Visit database lock. Estimate validity must be checked against assignment/context version.

**C. Patient location tracking** — unsupported/UNKNOWN. It would require a separately established positioning source, consent/privacy model, accuracy, timestamp, retention and access controls. Neither map routing nor QR reading automatically provides tracking.

## Preliminary contract — UNVERIFIED design only

This is an internal boundary proposal, **not the external team's API**, and does not prescribe their coordinate system or transport:

```ts
type HospitalRoomRef = { roomId: number };
type OriginRef = { externalLocationRef: string; observedAt?: string; source: string };
type TravelEstimate = {
  durationSeconds: number | null;
  status: 'available' | 'unavailable' | 'unmapped';
  calculatedAt: string;
  mapVersion: string;
  provenance: string;
  uncertaintySeconds?: number;
};
interface IndoorNavigationAdapter {
  resolveDestination(room: HospitalRoomRef): Promise<{ externalLocationRef: string } | null>;
  estimateTravel(input: {
    origin: OriginRef;
    destination: HospitalRoomRef;
    mobilityProfileRef?: string;
  }): Promise<TravelEstimate>;
  // Guidance output format/view handoff remains to be agreed with the external team.
}
```

No need to send patient identity to compute a room-to-room estimate. Unknown origin must remain unknown; never convert unavailable duration to zero. Contract acceptance should specify units, nonnegative finite bounds, versioned room mapping, cache/freshness policy, timeouts, unreachable destinations and graceful online failure. Guidance failure should not corrupt visit/check-in or secretly change SYSTEM selection.

## Open questions and integration gates

1. Which stable room/node identifiers, buildings/floors, entrances, lift/stair restrictions and map versions are available? Who owns mappings after room renumbering?
2. Is the system a map renderer, route computation service, travel estimator, positioning system, or some subset? Can estimates be returned without identity?
3. How is origin chosen and its confidence expressed? How are accessibility, walking speed, lift waiting, closures and multi-floor transfers modeled?
4. What authentication, network reachability, latency, rate limits, embedding/deep-link and offline behavior are supported?
5. Can deterministic versioned maps/estimate fixtures be exported for research? How can estimates be validated against measured travel without using evaluation outcomes to tune the candidate?

**INFERRED readiness**: suitable adapter seams exist, but implementation is blocked on the external contract and mapping. Phase 1 may prepare patient navigation UI states and collect a mapping specification; travel-aware routing remains a separate research phase. Do not invent endpoints, coordinates or positioning guarantees.
