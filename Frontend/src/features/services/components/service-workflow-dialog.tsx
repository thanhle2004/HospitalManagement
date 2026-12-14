"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  CircleAlert,
  Eye,
  GitBranch,
  Loader2,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  useCreateServiceDependency,
  useDeleteServiceDependency,
  useDeleteServiceStep,
  useServiceDetail,
} from "../hooks";
import type { ClinicService, ServiceStep } from "../types";
import { ServiceStepFormDialog } from "./service-step-form-dialog";
import { ServiceWorkflowPreview } from "./service-workflow-preview";
import { useT } from "@/i18n/provider";

type WorkflowView = "preview" | "edit";

interface ServiceWorkflowDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  service: ClinicService | null;
}

export function ServiceWorkflowDialog({
  open,
  onOpenChange,
  service,
}: ServiceWorkflowDialogProps) {
  const detail = useServiceDetail(service?.id ?? null, open);
  const createDependency = useCreateServiceDependency();
  const deleteDependency = useDeleteServiceDependency();
  const deleteStep = useDeleteServiceStep();
  const all = useT();
  const t = all.services.workflowDialog;

  const [stepFormOpen, setStepFormOpen] = useState(false);
  const [editingStep, setEditingStep] = useState<ServiceStep>();
  const [deleteTarget, setDeleteTarget] = useState<ServiceStep | null>(null);
  const [view, setView] = useState<WorkflowView>("preview");

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      onOpenChange(true);
      return;
    }
    setStepFormOpen(false);
    setEditingStep(undefined);
    setDeleteTarget(null);
    setView("preview");
    onOpenChange(false);
  };

  const steps = useMemo(
    () => [...(detail.data?.steps ?? [])].sort((a, b) => a.displayOrder - b.displayOrder),
    [detail.data?.steps],
  );

  const nextOrder = Math.max(0, ...steps.map((step) => step.displayOrder)) + 1;

  const openCreateStep = () => {
    setEditingStep(undefined);
    setStepFormOpen(true);
  };

  const openEditStep = (step: ServiceStep) => {
    setEditingStep(step);
    setStepFormOpen(true);
  };

  const addDependency = (stepId: number, requiredStepId: number) => {
    if (!service || stepId === requiredStepId) return;
    const target = steps.find((step) => step.id === stepId);
    if (!target || target.dependsOn.includes(requiredStepId)) return;
    createDependency.mutate(
      {
        serviceId: service.id,
        payload: { stepId, requiredStepId },
      },
    );
  };

  if (!service) return null;

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          className="max-h-[92vh] w-[calc(100%-2rem)] max-w-5xl overflow-y-auto"
          title={t.title(service.name)}
          description={t.description(service.code)}
        >
          {detail.isLoading && (
            <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin" />
              {t.loading}
            </div>
          )}

          {detail.isError && (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-lg border border-red-200 bg-red-50 p-6 text-center">
              <CircleAlert className="h-8 w-8 text-red-600" />
              <div>
                <p className="text-sm font-medium text-red-800">{t.loadFailed}</p>
                <p className="mt-1 text-xs text-red-700">{all.services.checkConnection}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => detail.refetch()}>
                {all.common.retry}
              </Button>
            </div>
          )}

          {detail.data && (
            <div className="space-y-5">
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2 sm:flex-row sm:items-center">
                <div className="flex rounded-lg bg-white p-1 shadow-sm" role="group" aria-label={t.viewMode}>
                  <button
                    type="button"
                    onClick={() => setView("preview")}
                    className={
                      view === "preview"
                        ? "inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white sm:flex-none"
                        : "inline-flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 sm:flex-none"
                    }
                    aria-pressed={view === "preview"}
                  >
                    <Eye className="h-4 w-4" />
                    {t.diagram}
                  </button>
                  <button
                    type="button"
                    onClick={() => setView("edit")}
                    className={
                      view === "edit"
                        ? "inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white sm:flex-none"
                        : "inline-flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 sm:flex-none"
                    }
                    aria-pressed={view === "edit"}
                  >
                    <Settings2 className="h-4 w-4" />
                    {t.manage}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 px-2 pb-1 sm:pb-0">
                  <Button size="sm" onClick={openCreateStep}>
                    <Plus className="h-4 w-4" />
                    {t.addRoom}
                  </Button>
                  <Badge variant="info">{t.steps(steps.length)}</Badge>
                  <Badge variant="default">
                    {t.dependencies(steps.reduce((total, step) => total + step.dependsOn.length, 0))}
                  </Badge>
                </div>
              </div>

              {view === "preview" ? (
                <ServiceWorkflowPreview
                  steps={steps}
                  editable
                  isMutating={createDependency.isPending || deleteDependency.isPending}
                  onCreateDependency={addDependency}
                  onDeleteDependency={(stepId, requiredStepId) =>
                    deleteDependency.mutate({ serviceId: service.id, stepId, requiredStepId })
                  }
                />
              ) : (
                <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
              <section className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">{t.stepsTitle}</h2>
                    <p className="mt-1 text-xs text-slate-500">{t.stepsHint}</p>
                  </div>
                  <Button size="sm" onClick={openCreateStep}>
                    <Plus className="h-4 w-4" />
                    {t.addStep}
                  </Button>
                </div>

                {steps.length === 0 ? (
                  <button
                    type="button"
                    onClick={openCreateStep}
                    className="flex min-h-56 w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center transition-colors hover:border-slate-400 hover:bg-slate-100"
                  >
                    <GitBranch className="h-9 w-9 text-slate-400" />
                    <span className="mt-3 text-sm font-medium text-slate-800">
                      {t.emptyTitle}
                    </span>
                    <span className="mt-1 max-w-sm text-xs text-slate-500">
                      {t.emptyHint}
                    </span>
                  </button>
                ) : (
                  <ol className="space-y-2">
                    {steps.map((step, index) => {
                      const prerequisites = step.dependsOn
                        .map((id) => steps.find((candidate) => candidate.id === id))
                        .filter((candidate): candidate is ServiceStep => !!candidate);

                      return (
                        <li key={step.id}>
                          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <div className="flex items-start gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sm font-semibold text-sky-800">
                                {step.displayOrder}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="font-mono text-sm font-semibold text-slate-900">
                                    {step.code}
                                  </h3>
                                  <Badge variant="info">{step.roomType.name}</Badge>
                                  <Badge variant={step.isOptional ? "warning" : "success"}>
                                    {step.isOptional ? t.optional : t.required}
                                  </Badge>
                                </div>

                                <div className="mt-3">
                                  <p className="text-xs font-medium text-slate-500">{t.opensAfter}</p>
                                  {prerequisites.length > 0 ? (
                                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                                      {prerequisites.map((requiredStep) => (
                                        <span
                                          key={requiredStep.id}
                                          className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700"
                                        >
                                          {requiredStep.code}
                                          <button
                                            type="button"
                                            className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-red-600 disabled:opacity-50"
                                            title={t.removePrerequisite(requiredStep.code)}
                                            aria-label={t.removePrerequisite(requiredStep.code)}
                                            disabled={deleteDependency.isPending}
                                            onClick={() =>
                                              deleteDependency.mutate({
                                                serviceId: service.id,
                                                stepId: step.id,
                                                requiredStepId: requiredStep.id,
                                              })
                                            }
                                          >
                                            <X className="h-3 w-3" />
                                          </button>
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="mt-1 text-xs text-slate-500">
                                      {t.noPrerequisite}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex shrink-0 gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  title={t.editStep(step.code)}
                                  aria-label={t.editStep(step.code)}
                                  onClick={() => openEditStep(step)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  title={t.deleteStep(step.code)}
                                  aria-label={t.deleteStep(step.code)}
                                  onClick={() => setDeleteTarget(step)}
                                >
                                  <Trash2 className="h-4 w-4 text-red-600" />
                                </Button>
                              </div>
                            </div>
                          </div>
                          {index < steps.length - 1 && (
                            <div className="flex h-6 items-center pl-4 text-slate-300" aria-hidden="true">
                              <ArrowDown className="h-4 w-4" />
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>

              <aside className="space-y-4">
                <div className="rounded-xl border border-sky-200 bg-sky-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-sky-800">
                    {t.summary}
                  </p>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-sky-700">{t.totalSteps}</dt>
                      <dd className="mt-0.5 font-semibold text-sky-950">{steps.length}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-sky-700">{t.optionalSteps}</dt>
                      <dd className="mt-0.5 font-semibold text-sky-950">
                        {steps.filter((step) => step.isOptional).length}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-sky-700">{t.prerequisites}</dt>
                      <dd className="mt-0.5 font-semibold text-sky-950">
                        {steps.reduce((total, step) => total + step.dependsOn.length, 0)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-sky-700">{t.roomTypes}</dt>
                      <dd className="mt-0.5 font-semibold text-sky-950">
                        {new Set(steps.map((step) => step.roomType.id)).size}
                      </dd>
                    </div>
                  </dl>
                </div>
                  </aside>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ServiceStepFormDialog
        open={stepFormOpen}
        onOpenChange={setStepFormOpen}
        serviceId={service.id}
        step={editingStep}
        suggestedOrder={nextOrder}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(nextOpen) => !nextOpen && setDeleteTarget(null)}
        title={t.deleteTitle}
        description={t.deleteDescription(deleteTarget?.code ?? "")}
        confirmLabel={t.deleteConfirm}
        isLoading={deleteStep.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteStep.mutate(
            { serviceId: service.id, stepId: deleteTarget.id },
            { onSuccess: () => setDeleteTarget(null) },
          );
        }}
      />
    </>
  );
}
