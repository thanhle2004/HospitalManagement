import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import { BENCHMARK_ALGORITHM_LABELS } from '../benchmark/benchmark-strategy.factory';
import { BenchmarkConfig, BenchmarkEvent, BenchmarkRunResult, BenchmarkScenario } from '../benchmark/benchmark.types';
import { ActionMask, buildActionCatalog, buildActionMask } from './action-mask';
import { enumerateValidActions } from './valid-action.enumerator';
import { RoutingAction, RoutingObservation, ValidActionSet } from './research-routing.types';
import { WaitingTimeRewardCalculator } from './reward-calculator';
import { applyResearchScenarioVariant, ResearchScenarioVariant } from './research-scenario-variant';

type StepStatus = 'LOCKED' | 'READY' | 'QUEUED' | 'IN_SERVICE' | 'COMPLETED';
interface StepState { status: StepStatus; readyAtMs: number; startedAtMs?: number; }
interface PatientState { completedAtMs?: number; steps: Map<string, StepState>; }
interface QueueItem { patientId: string; serviceId: string; readyAtMs: number; queuedAtMs: number; sequence: number; }
interface RoomState { id: string; serviceId: string; sortOrder: number; expectedAverageProcessTimeSeconds: number; queue: QueueItem[]; active?: QueueItem & { endsAtMs: number }; busyTimeMs: number; patientsServed: number; }
export interface EpisodeStepResult { observation: RoutingObservation | null; reward: number; terminated: boolean; truncated: false; info: { simTimeMs: number; validActionCount: number }; }
export interface QueueIntervalObservation { startMs: number; endMs: number; waitingCount: number; }
export interface ResearchEpisodeSnapshotV1 {
  schemaVersion: 1;
  scenario: BenchmarkScenario;
  patients: Array<{ patientId: string; completedAtMs?: number; steps: Array<{ stepId: string; state: StepState }> }>;
  rooms: RoomState[];
  events: BenchmarkEvent[];
  waits: number[];
  lengthsOfStay: number[];
  now: number;
  sequence: number;
  pendingPatientId: string | null;
  terminated: boolean;
  transitionWaitingMs: number;
}

export class ResearchEpisodeController {
  private scenario!: BenchmarkScenario; private patients = new Map<string, PatientState>(); private rooms: RoomState[] = [];
  private events: BenchmarkEvent[] = []; private waits: number[] = []; private lengthsOfStay: number[] = [];
  private now = 0; private sequence = 0; private pendingPatientId: string | null = null; private terminated = false; private closed = false;
  private actionCatalog: readonly RoutingAction[] = []; private transitionWaitingMs = 0;
  private queueIntervalObserver?: (interval: QueueIntervalObservation) => void;
  constructor(private readonly rewards = new WaitingTimeRewardCalculator()) {}

  reset(config: Omit<BenchmarkConfig, 'seed'>, seed: number, variant?: ResearchScenarioVariant): RoutingObservation { return this.resetScenario(applyResearchScenarioVariant(generateBenchmarkScenario({ ...config, seed }), variant)); }
  resetScenario(scenario: BenchmarkScenario): RoutingObservation {
    this.scenario = structuredClone(scenario); this.patients = new Map();
    this.rooms = this.scenario.rooms.map((room) => ({ ...room, queue: [], busyTimeMs: 0, patientsServed: 0 }));
    this.events = []; this.waits = []; this.lengthsOfStay = []; this.now = 0; this.sequence = 0; this.pendingPatientId = null;
    this.terminated = false; this.closed = false; this.transitionWaitingMs = 0; this.actionCatalog = buildActionCatalog(this.scenario);
    this.advanceUntilDecision(); const result = this.getObservation();
    if (!result) throw new Error('Episode terminated before its first routing decision'); return result;
  }
  snapshot(): ResearchEpisodeSnapshotV1 {
    if (this.closed) throw new Error('Cannot snapshot a closed episode controller');
    return structuredClone({ schemaVersion: 1 as const, scenario: this.scenario,
      patients: [...this.patients].map(([patientId, state]) => ({ patientId, completedAtMs: state.completedAtMs,
        steps: [...state.steps].map(([stepId, step]) => ({ stepId, state: { ...step } })) })),
      rooms: this.rooms, events: this.events, waits: this.waits, lengthsOfStay: this.lengthsOfStay,
      now: this.now, sequence: this.sequence, pendingPatientId: this.pendingPatientId,
      terminated: this.terminated, transitionWaitingMs: this.transitionWaitingMs });
  }
  restore(snapshot: ResearchEpisodeSnapshotV1): void {
    const value = structuredClone(snapshot);
    if (!value || value.schemaVersion !== 1) throw new Error('Unsupported research episode snapshot version');
    if (!value.scenario || value.scenario.schemaVersion !== 1 || !Array.isArray(value.patients) || !Array.isArray(value.rooms) ||
      !Array.isArray(value.events) || !Array.isArray(value.waits) || !Array.isArray(value.lengthsOfStay)) throw new Error('Corrupted research episode snapshot');
    const stepIds = new Set(value.scenario.steps.map((step) => step.id)); const patientIds = new Set(value.scenario.patients.map((patient) => patient.id));
    const roomIds = new Set(value.scenario.rooms.map((room) => room.id));
    if (stepIds.size !== value.scenario.steps.length || patientIds.size !== value.scenario.patients.length || roomIds.size !== value.scenario.rooms.length ||
      value.rooms.length !== value.scenario.rooms.length || !Number.isFinite(value.now) || !Number.isInteger(value.sequence) || value.sequence < 0 ||
      !Number.isFinite(value.transitionWaitingMs)) throw new Error('Corrupted research episode snapshot');
    if (new Set(value.patients.map((patient) => patient.patientId)).size !== value.patients.length ||
      value.patients.some((patient) => !patientIds.has(patient.patientId) || patient.steps.length !== stepIds.size ||
        new Set(patient.steps.map((step) => step.stepId)).size !== stepIds.size || patient.steps.some((step) => !stepIds.has(step.stepId)))) throw new Error('Corrupted research episode snapshot');
    if (new Set(value.rooms.map((room) => room.id)).size !== roomIds.size || value.rooms.some((room) => !roomIds.has(room.id) ||
      !stepIds.has(room.serviceId) || room.queue.some((item) => !patientIds.has(item.patientId) || !stepIds.has(item.serviceId)) ||
      (room.active && (!patientIds.has(room.active.patientId) || !stepIds.has(room.active.serviceId))))) throw new Error('Corrupted research episode snapshot');
    if (value.pendingPatientId !== null && !value.patients.some((patient) => patient.patientId === value.pendingPatientId)) throw new Error('Corrupted research episode snapshot');
    this.scenario = value.scenario; this.patients = new Map(value.patients.map((patient) => [patient.patientId,
      { completedAtMs: patient.completedAtMs, steps: new Map(patient.steps.map((step) => [step.stepId, step.state])) }]));
    this.rooms = value.rooms; this.events = value.events; this.waits = value.waits; this.lengthsOfStay = value.lengthsOfStay;
    this.now = value.now; this.sequence = value.sequence; this.pendingPatientId = value.pendingPatientId;
    this.terminated = value.terminated; this.closed = false; this.transitionWaitingMs = value.transitionWaitingMs;
    this.actionCatalog = buildActionCatalog(this.scenario);
    if (!this.terminated && (!this.pendingPatientId || this.getValidActions().actions.length === 0)) throw new Error('Corrupted research episode snapshot');
  }
  getObservation(): RoutingObservation | null {
    if (!this.pendingPatientId || this.terminated) return null;
    const state = this.patients.get(this.pendingPatientId)!;
    return { schemaVersion: 1, decisionTimeMs: this.now, patientId: this.pendingPatientId,
      hasActiveAssignment: [...state.steps.values()].some((step) => step.status === 'QUEUED' || step.status === 'IN_SERVICE'),
      steps: this.scenario.steps.map((definition, index) => ({ visitStepId: definition.id, strategyVisitStepId: index + 1, displayOrder: index + 1, status: state.steps.get(definition.id)!.status, dependencyVisitStepIds: [...definition.dependencies], expectedAverageProcessTimeSeconds: definition.expectedAverageProcessTimeSeconds })),
      rooms: this.rooms.map((room) => ({ roomId: room.id, strategyRoomId: room.sortOrder, serviceVisitStepId: room.serviceId, sortOrder: room.sortOrder, isAvailable: true, capacity: 1, inServiceCount: room.active ? 1 : 0, waitingCount: room.queue.length })) };
  }
  getValidActions(): ValidActionSet { const value = this.getObservation(); return value ? enumerateValidActions(value) : { actions: [] }; }
  getActionMask(): ActionMask { return buildActionMask(this.actionCatalog, this.getValidActions()); }
  step(action: RoutingAction): EpisodeStepResult {
    if (this.closed) throw new Error('Episode controller is closed');
    if (this.terminated || !this.pendingPatientId) throw new Error('Episode has no pending routing decision');
    if (!this.getValidActions().actions.some((item) => item.visitStepId === action.visitStepId && item.roomId === action.roomId)) throw new Error(`Invalid routing action outside the valid action set: ${action.visitStepId}/${action.roomId}`);
    const state = this.patients.get(this.pendingPatientId)!; const step = state.steps.get(action.visitStepId)!; const room = this.rooms.find((item) => item.id === action.roomId)!;
    room.queue.push({ patientId: this.pendingPatientId, serviceId: action.visitStepId, readyAtMs: step.readyAtMs, queuedAtMs: this.now, sequence: this.sequence++ });
    step.status = 'QUEUED'; this.emit({ simTimeMs: this.now, type: 'QUEUED', patientId: this.pendingPatientId, serviceId: action.visitStepId, roomId: room.id });
    this.pendingPatientId = null; this.transitionWaitingMs = 0; this.advanceUntilDecision();
    return { observation: this.getObservation(), reward: this.rewards.transition(this.transitionWaitingMs), terminated: this.terminated, truncated: false, info: { simTimeMs: this.now, validActionCount: this.getValidActions().actions.length } };
  }
  isTerminated(): boolean { return this.terminated; }
  setQueueIntervalObserver(observer?: (interval: QueueIntervalObservation) => void): void { this.queueIntervalObserver = observer; }
  close(): void { this.closed = true; }
  getEpisodeMetrics(): BenchmarkRunResult {
    const sum = (v: number[]) => v.reduce((a, b) => a + b, 0); const sorted = [...this.waits].sort((a, b) => a - b);
    const rooms = this.rooms.map((room) => ({ roomId: room.id, serviceId: room.serviceId, patientsServed: room.patientsServed, busyTimeMs: room.busyTimeMs, utilizationPct: this.now ? room.busyTimeMs / this.now * 100 : 0 }));
    return { algorithm: 'SYSTEM', algorithmLabel: BENCHMARK_ALGORITHM_LABELS.SYSTEM, seed: this.scenario.seed, workflow: this.scenario.workflow, processingProfile: this.scenario.processingProfile, scenarioId: this.scenario.scenarioId, services: this.scenario.steps, patientCount: this.scenario.patients.length, simulationTimeMs: this.now,
      metrics: { averageWaitingTimeMs: this.waits.length ? sum(this.waits) / this.waits.length : 0, p95WaitingTimeMs: sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * .95) - 1)] : 0, maxWaitingTimeMs: sorted.length ? sorted[sorted.length - 1] : 0, averageLengthOfStayMs: this.lengthsOfStay.length ? sum(this.lengthsOfStay) / this.lengthsOfStay.length : 0, throughputPerSimHour: this.now ? this.scenario.patients.length / (this.now / 3_600_000) : 0, averageRoomUtilizationPct: rooms.length ? sum(rooms.map((r) => r.utilizationPct)) / rooms.length : 0, completedPatientCount: this.lengthsOfStay.length }, rooms, events: [...this.events] };
  }
  private emit(event: BenchmarkEvent): void { if (this.events.length < 2_000) this.events.push(event); }
  private unlock(id: string): void { const state = this.patients.get(id)!; for (const d of this.scenario.steps) { const s = state.steps.get(d.id)!; if (s.status === 'LOCKED' && d.dependencies.every((x) => state.steps.get(x)?.status === 'COMPLETED')) { s.status = 'READY'; s.readyAtMs = this.now; this.emit({ simTimeMs: this.now, type: 'STEP_READY', patientId: id, serviceId: d.id }); } } }
  private findDecision(): string | null { for (const p of this.scenario.patients) { const s = this.patients.get(p.id); if (s && ![...s.steps.values()].some((x) => x.status === 'QUEUED' || x.status === 'IN_SERVICE') && [...s.steps.values()].some((x) => x.status === 'READY')) return p.id; } return null; }
  private startIdleRooms(): void { const byId = new Map(this.scenario.patients.map((p) => [p.id, p])); for (const room of this.rooms) { if (room.active || !room.queue.length) continue; room.queue.sort((a, b) => a.readyAtMs - b.readyAtMs || a.sequence - b.sequence); const item = room.queue.shift()!; const step = this.patients.get(item.patientId)!.steps.get(item.serviceId)!; step.status = 'IN_SERVICE'; step.startedAtMs = this.now; this.waits.push(this.now - item.queuedAtMs); room.active = { ...item, endsAtMs: this.now + byId.get(item.patientId)!.serviceDurationsMs[item.serviceId] }; this.emit({ simTimeMs: this.now, type: 'SERVICE_STARTED', patientId: item.patientId, serviceId: item.serviceId, roomId: room.id }); } }
  private advanceUntilDecision(): void {
    while (!this.terminated) {
      const decision = this.findDecision();
      if (decision) {
        this.pendingPatientId = decision;
        if (this.getValidActions().actions.length === 0) throw new Error('Benchmark deadlock: routing decision has no valid actions');
        return;
      }
      this.startIdleRooms();
      const arrival = this.scenario.patients.find((p) => !this.patients.has(p.id))?.arrivalTimeMs;
      const completion = this.rooms.reduce<number | undefined>((min, r) => r.active && (min === undefined || r.active.endsAtMs < min) ? r.active.endsAtMs : min, undefined);
      const times = [arrival, completion].filter((v): v is number => v !== undefined);
      if (!times.length) { if (this.lengthsOfStay.length === this.scenario.patients.length) { this.terminated = true; return; } throw new Error('Benchmark deadlock: no pending arrival or service completion'); }
      const next = Math.min(...times); const waitingCount = this.rooms.reduce((n, r) => n + r.queue.length, 0);
      this.queueIntervalObserver?.({ startMs: this.now, endMs: next, waitingCount });
      this.transitionWaitingMs += waitingCount * (next - this.now); this.now = next;
      for (const room of this.rooms) if (room.active?.endsAtMs === this.now) { const done = room.active; room.active = undefined; room.busyTimeMs += this.now - (this.patients.get(done.patientId)!.steps.get(done.serviceId)!.startedAtMs ?? this.now); room.patientsServed++; this.patients.get(done.patientId)!.steps.get(done.serviceId)!.status = 'COMPLETED'; this.emit({ simTimeMs: this.now, type: 'SERVICE_COMPLETED', patientId: done.patientId, serviceId: done.serviceId, roomId: room.id }); this.unlock(done.patientId); const state = this.patients.get(done.patientId)!; if ([...state.steps.values()].every((s) => s.status === 'COMPLETED')) { this.lengthsOfStay.push(this.now - this.scenario.patients.find((p) => p.id === done.patientId)!.arrivalTimeMs); this.emit({ simTimeMs: this.now, type: 'PATIENT_COMPLETED', patientId: done.patientId }); } }
      for (const p of this.scenario.patients.filter((x) => x.arrivalTimeMs === this.now)) { this.patients.set(p.id, { steps: new Map(this.scenario.steps.map((s) => [s.id, { status: 'LOCKED' as const, readyAtMs: this.now }])) }); this.emit({ simTimeMs: this.now, type: 'ARRIVED', patientId: p.id }); this.unlock(p.id); }
    }
  }
}
