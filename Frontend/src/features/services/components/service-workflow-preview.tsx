"use client";

import { type PointerEvent, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, GitBranch, Link2, Loader2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ServiceStep } from "../types";

const NODE_WIDTH = 220, NODE_HEIGHT = 104, COLUMN_GAP = 120, ROW_GAP = 34;
const PADDING_X = 56, HEADER_HEIGHT = 54, PADDING_BOTTOM = 42;
interface Point { x: number; y: number }
interface WorkflowGraph { layers: ServiceStep[][]; positions: Map<number, Point>; width: number; height: number }
interface Props {
  steps: ServiceStep[];
  editable?: boolean;
  isMutating?: boolean;
  onCreateDependency?: (stepId: number, requiredStepId: number) => void;
  onDeleteDependency?: (stepId: number, requiredStepId: number) => void;
}

function buildWorkflowGraph(steps: ServiceStep[]): WorkflowGraph {
  const stepsById = new Map(steps.map((step) => [step.id, step]));
  const layerById = new Map<number, number>();
  const visiting = new Set<number>();
  const findLayer = (step: ServiceStep): number => {
    const cached = layerById.get(step.id);
    if (cached !== undefined) return cached;
    if (visiting.has(step.id)) return 0;
    visiting.add(step.id);
    const prerequisites = step.dependsOn
      .map((id) => stepsById.get(id))
      .filter((item): item is ServiceStep => !!item)
      .map(findLayer);
    visiting.delete(step.id);
    const layer = prerequisites.length ? Math.max(...prerequisites) + 1 : 0;
    layerById.set(step.id, layer);
    return layer;
  };
  steps.forEach(findLayer);
  const layers = Array.from({ length: Math.max(0, ...layerById.values()) + 1 }, () => [] as ServiceStep[]);
  steps.forEach((step) => layers[layerById.get(step.id) ?? 0].push(step));
  layers.forEach((layer) => layer.sort((a, b) => a.displayOrder - b.displayOrder));
  const maxRows = Math.max(1, ...layers.map((layer) => layer.length));
  const contentHeight = maxRows * NODE_HEIGHT + Math.max(0, maxRows - 1) * ROW_GAP;
  const width = PADDING_X * 2 + layers.length * NODE_WIDTH + Math.max(0, layers.length - 1) * COLUMN_GAP;
  const height = HEADER_HEIGHT + contentHeight + PADDING_BOTTOM;
  const positions = new Map<number, Point>();
  layers.forEach((layer, column) => {
    const layerHeight = layer.length * NODE_HEIGHT + Math.max(0, layer.length - 1) * ROW_GAP;
    layer.forEach((step, row) => positions.set(step.id, {
      x: PADDING_X + column * (NODE_WIDTH + COLUMN_GAP),
      y: HEADER_HEIGHT + (contentHeight - layerHeight) / 2 + row * (NODE_HEIGHT + ROW_GAP),
    }));
  });
  return { layers, positions, width, height };
}

function pathBetween(start: Point, end: Point) {
  const direction = end.x >= start.x ? 1 : -1;
  const curve = Math.max(48, Math.abs(end.x - start.x) / 2);
  return `M ${start.x} ${start.y} C ${start.x + curve * direction} ${start.y}, ${end.x - curve * direction} ${end.y}, ${end.x} ${end.y}`;
}

function StepCard({ step, editable, active, onStart }: { step: ServiceStep; editable: boolean; active: boolean; onStart: (event: PointerEvent<HTMLButtonElement>) => void }) {
  return (
    <div className={`relative flex h-full w-full flex-col rounded-xl border bg-white p-3 shadow-sm ${active ? "border-sky-500 ring-2 ring-sky-200" : "border-slate-200"}`}>
      {editable && <button type="button" data-workflow-target={step.id} className="absolute -left-2.5 top-1/2 z-10 h-5 w-5 -translate-y-1/2 rounded-full border-2 border-white bg-slate-400 shadow transition hover:scale-125 hover:bg-sky-600" title={`Thả mũi tên vào ${step.code}`} aria-label={`Điểm nhận liên kết của bước ${step.code}`} />}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-semibold text-sky-800">{step.displayOrder}</span>
          <p className="truncate font-mono text-xs font-semibold text-slate-900">{step.code}</p>
        </div>
        <span className={step.isOptional ? "rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700" : "rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700"}>{step.isOptional ? "Tuỳ chọn" : "Bắt buộc"}</span>
      </div>
      <p className="mt-3 line-clamp-2 text-sm font-medium leading-5 text-slate-700">{step.roomType.name}</p>
      <p className="mt-auto pt-1 text-[10px] text-slate-500">{step.dependsOn.length ? `Chờ ${step.dependsOn.length} bước hoàn tất` : "Có thể bắt đầu ngay"}</p>
      {editable && (
        <button type="button" onPointerDown={onStart} className="absolute -right-3 top-1/2 z-10 flex h-6 w-6 -translate-y-1/2 touch-none items-center justify-center rounded-full border-2 border-white bg-sky-500 text-white shadow transition hover:scale-125 hover:bg-sky-600" title={`Kéo mũi tên từ ${step.code}`} aria-label={`Bắt đầu kéo liên kết từ bước ${step.code}`}>
          <Link2 className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

export function ServiceWorkflowPreview({ steps, editable = false, isMutating = false, onCreateDependency, onDeleteDependency }: Props) {
  const [sourceStepId, setSourceStepId] = useState<number | null>(null);
  const [pointer, setPointer] = useState<Point | null>(null);
  const graph = useMemo(() => buildWorkflowGraph(steps), [steps]);
  const stepsById = useMemo(() => new Map(steps.map((step) => [step.id, step])), [steps]);
  const dependencyCount = steps.reduce((sum, step) => sum + step.dependsOn.length, 0);
  const stop = () => { setSourceStepId(null); setPointer(null); };
  const eventPoint = (event: PointerEvent<SVGSVGElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * graph.width, y: ((event.clientY - rect.top) / rect.height) * graph.height };
  };
  const finish = (event: PointerEvent<SVGSVGElement>) => {
    if (sourceStepId === null) return;
    const element = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
    const targetId = Number(element?.closest<HTMLElement>("[data-workflow-target]")?.dataset.workflowTarget);
    const target = stepsById.get(targetId);
    if (target && targetId !== sourceStepId && !target.dependsOn.includes(sourceStepId)) onCreateDependency?.(targetId, sourceStepId);
    stop();
  };

  if (!steps.length) return <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center"><GitBranch className="h-9 w-9 text-slate-400" /><p className="mt-3 text-sm font-medium text-slate-800">Quy trình chưa có bước khám</p><p className="mt-1 text-xs text-slate-500">Thêm các loại phòng trước khi nối quy trình.</p></div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4">
        <div className="flex items-start gap-3"><div className="rounded-lg bg-white p-2 shadow-sm"><GitBranch className="h-5 w-5 text-sky-700" /></div><div><p className="text-sm font-semibold text-sky-950">Sơ đồ quy trình tương tác</p><p className="mt-1 text-xs leading-5 text-sky-800">Kéo từ chấm xanh bên phải bước nguồn đến chấm bên trái bước đích để tạo mũi tên. Nhấn vào mũi tên hiện có để xoá.</p></div></div>
        <div className="flex items-center gap-2">{isMutating && <Loader2 className="h-4 w-4 animate-spin text-sky-700" />}<Badge variant="info">{graph.layers.length} giai đoạn</Badge><Badge variant="default">{dependencyCount} ràng buộc</Badge></div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50">
        <svg width={graph.width} height={graph.height} viewBox={`0 0 ${graph.width} ${graph.height}`} role="img" aria-labelledby="workflow-title workflow-description" className={`block max-w-none select-none ${sourceStepId !== null ? "cursor-crosshair" : ""}`} onPointerMove={(event) => sourceStepId !== null && setPointer(eventPoint(event))} onPointerUp={finish} onPointerCancel={stop} onPointerLeave={(event) => { if (event.buttons === 0) stop(); }}>
          <title id="workflow-title">Sơ đồ quy trình dịch vụ khám</title><desc id="workflow-description">Kéo giữa các điểm nối để tạo mũi tên ràng buộc trước sau.</desc>
          <defs><pattern id="workflow-grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#cbd5e1" opacity="0.45" /></pattern><marker id="workflow-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth"><path d="M 0 0 L 8 4 L 0 8 z" fill="#38bdf8" /></marker><marker id="workflow-arrow-draft" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth"><path d="M 0 0 L 8 4 L 0 8 z" fill="#0284c7" /></marker></defs>
          <rect width={graph.width} height={graph.height} fill="url(#workflow-grid)" />
          {graph.layers.map((_, index) => { const x = PADDING_X + index * (NODE_WIDTH + COLUMN_GAP) + NODE_WIDTH / 2; return <text key={index} x={x} y={28} textAnchor="middle" className="fill-slate-500 text-[11px] font-semibold uppercase tracking-wider">{index ? `Giai đoạn ${index + 1}` : "Bắt đầu"}</text>; })}
          {steps.flatMap((step) => step.dependsOn.map((requiredId) => {
            const source = graph.positions.get(requiredId), target = graph.positions.get(step.id);
            if (!source || !target || !stepsById.has(requiredId)) return null;
            const path = pathBetween({ x: source.x + NODE_WIDTH + 3, y: source.y + NODE_HEIGHT / 2 }, { x: target.x - 8, y: target.y + NODE_HEIGHT / 2 });
            return <g key={`${requiredId}-${step.id}`} className="group"><path d={path} fill="none" stroke="transparent" strokeWidth="14" className={editable ? "cursor-pointer" : ""} onClick={() => editable && !isMutating && onDeleteDependency?.(step.id, requiredId)}><title>{editable ? "Nhấn để xoá ràng buộc" : "Phải hoàn tất trước"}</title></path><path d={path} fill="none" stroke="#38bdf8" strokeWidth="2.5" markerEnd="url(#workflow-arrow)" className={editable ? "pointer-events-none group-hover:stroke-red-500" : "pointer-events-none"} /></g>;
          }))}
          {sourceStepId !== null && pointer && (() => { const source = graph.positions.get(sourceStepId); return source ? <path d={pathBetween({ x: source.x + NODE_WIDTH + 3, y: source.y + NODE_HEIGHT / 2 }, pointer)} fill="none" stroke="#0284c7" strokeWidth="2.5" strokeDasharray="6 5" markerEnd="url(#workflow-arrow-draft)" pointerEvents="none" /> : null; })()}
          {steps.map((step) => { const position = graph.positions.get(step.id)!; return <foreignObject key={step.id} x={position.x} y={position.y} width={NODE_WIDTH} height={NODE_HEIGHT} overflow="visible"><StepCard step={step} editable={editable && !isMutating} active={sourceStepId === step.id} onStart={(event) => { event.preventDefault(); event.stopPropagation(); setSourceStepId(step.id); setPointer({ x: position.x + NODE_WIDTH + 3, y: position.y + NODE_HEIGHT / 2 }); }} /></foreignObject>; })}
        </svg>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600"><span className="inline-flex items-center gap-1.5"><ArrowRight className="h-4 w-4 text-sky-500" />Mũi tên: phải hoàn tất trước</span>{editable && <span className="inline-flex items-center gap-1.5"><Trash2 className="h-4 w-4 text-red-500" />Nhấn mũi tên để xoá</span>}<span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-green-600" />Xanh: bước bắt buộc</span><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" />Vàng: bước tuỳ chọn</span></div>
    </div>
  );
}
