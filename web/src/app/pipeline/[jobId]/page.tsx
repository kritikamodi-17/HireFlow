"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
} from "@dnd-kit/core";
import { useDroppable } from "@dnd-kit/core";
import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { AppShell } from "@/components/AppShell";
import { authHeaders } from "@/lib/client-auth";

type Card = {
  id: string;
  stage: string;
  match_score: number;
  full_name: string;
  email: string;
  voice_score?: number | null;
};

function Column({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{
        minWidth: 220,
        background: isOver ? "rgba(15,118,110,0.08)" : "rgba(255,255,255,0.55)",
        border: "1px solid var(--slate-200)",
        borderRadius: 12,
        padding: "0.75rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.55rem",
      }}
    >
      <strong style={{ fontSize: "0.85rem", letterSpacing: "0.04em" }}>{title}</strong>
      {children}
    </div>
  );
}

function CardItem({
  card,
  onVoice,
}: {
  card: Card;
  onVoice: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: card.id,
    data: { stage: card.stage },
  });
  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.6 : 1,
    background: "white",
    border: "1px solid var(--slate-200)",
    borderRadius: 10,
    padding: "0.7rem",
  };
  return (
    <div ref={setNodeRef} style={style}>
      <div {...listeners} {...attributes} style={{ cursor: "grab" }}>
        <div style={{ fontWeight: 600 }}>{card.full_name}</div>
        <div className="muted" style={{ fontSize: "0.8rem" }}>
          {Math.round(card.match_score * 100)}% match
          {card.voice_score != null ? ` · voice ${Math.round(card.voice_score)}` : ""}
        </div>
      </div>
      <button
        className="btn secondary"
        style={{ marginTop: 8, width: "100%", fontSize: "0.75rem", padding: "0.35rem 0.5rem" }}
        onClick={() => onVoice(card.id)}
      >
        AI voice screen
      </button>
    </div>
  );
}

export default function PipelinePage() {
  const params = useParams<{ jobId: string }>();
  const [title, setTitle] = useState("Pipeline");
  const [stages, setStages] = useState<string[]>([]);
  const [columns, setColumns] = useState<Record<string, Card[]>>({});
  const [voiceResult, setVoiceResult] = useState<{ name?: string; score?: number; transcript?: string } | null>(
    null,
  );
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  async function load() {
    const res = await fetch(`/api/v1/pipeline/${params.jobId}`, { headers: authHeaders() });
    const data = await res.json();
    setTitle(data.job?.title ? `${data.job.title} pipeline` : "Pipeline");
    setStages(data.stages || []);
    setColumns(data.columns || {});
  }

  useEffect(() => {
    if (params.jobId) load().catch(() => undefined);
  }, [params.jobId]);

  const flat = useMemo(() => Object.values(columns).flat(), [columns]);

  async function onDragEnd(event: DragEndEvent) {
    const applicationId = String(event.active.id);
    const overId = event.over?.id ? String(event.over.id) : null;
    if (!overId) return;
    const nextStage = stages.includes(overId)
      ? overId
      : flat.find((c) => c.id === overId)?.stage;
    if (!nextStage) return;
    const current = flat.find((c) => c.id === applicationId);
    if (!current || current.stage === nextStage) return;

    setColumns((prev) => {
      const copy: Record<string, Card[]> = Object.fromEntries(
        Object.entries(prev).map(([k, v]) => [k, [...v]]),
      );
      for (const key of Object.keys(copy)) {
        copy[key] = copy[key].filter((c) => c.id !== applicationId);
      }
      copy[nextStage] = [...(copy[nextStage] || []), { ...current, stage: nextStage }];
      return copy;
    });

    await fetch(`/api/v1/pipeline/${params.jobId}`, {
      method: "PATCH",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId, stage: nextStage }),
    });
  }

  async function runVoice(applicationId: string) {
    const res = await fetch(`/api/v1/applications/${applicationId}/voice-screen`, {
      method: "POST",
      headers: authHeaders(),
    });
    const data = await res.json();
    setVoiceResult({
      score: data.voiceScore,
      transcript: data.transcript,
    });
    await load();
  }

  return (
    <AppShell title={title}>
      <p className="muted" style={{ marginTop: 0 }}>
        Drag candidates between stages. Trigger a simulated Conversational Voice AI screen from any card.
      </p>
      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={onDragEnd}>
        <div style={{ display: "flex", gap: "0.75rem", overflowX: "auto", paddingBottom: "1rem" }}>
          {stages.map((stage) => (
            <Column key={stage} id={stage} title={stage}>
              {(columns[stage] || []).map((card) => (
                <CardItem key={card.id} card={card} onVoice={runVoice} />
              ))}
            </Column>
          ))}
        </div>
      </DndContext>
      {voiceResult ? (
        <div className="card" style={{ padding: "1rem", marginTop: "1rem" }}>
          <strong>Voice screen result — score {voiceResult.score}/100</strong>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: "0.85rem", marginBottom: 0 }}>
            {voiceResult.transcript}
          </pre>
        </div>
      ) : null}
    </AppShell>
  );
}
