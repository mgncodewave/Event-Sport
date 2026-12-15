"use client";

import { Loader2, RefreshCw, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { sec_documents } from "@/messages/sections/documents";
import { sec_ui } from "@/messages/sections/ui";
import { requestViewLink } from "./review-actions";

const messages = { documents: sec_documents, ui: sec_ui } as const;

const t = messages.documents.review;

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 4;
export const ZOOM_STEP = 0.25;

/** Size of the picture once fitted to the frame, zoomed and turned (a quarter turn swaps width and height). */
export function fitSize(
  frame: { width: number; height: number },
  natural: { width: number; height: number },
  zoom: number,
  rotation: number,
) {
  const turned = rotation % 180 !== 0;
  const shown = turned ? { width: natural.height, height: natural.width } : natural;
  const fit = Math.min(frame.width / shown.width, frame.height / shown.height, 1) * zoom;
  return {
    box: { width: Math.round(shown.width * fit), height: Math.round(shown.height * fit) },
    image: { width: Math.round(natural.width * fit), height: Math.round(natural.height * fit) },
  };
}

type Source = { state: "loading" } | { state: "ready"; href: string } | { state: "failed" };

/**
 * The paper on screen. The address is asked from the server at the moment of showing (5-minute signed link), the
 * picture is never offered for saving, and zoom and turn are done here without asking the server again. The name and
 * the time are already burned into the picture by the server; this window adds no download, no print, no copy.
 */
export function DocumentViewer({
  documentId,
  contentType,
  label,
  zoom,
  rotation,
  onZoom,
  onRotate,
  onReset,
}: {
  documentId: string;
  contentType: "image/jpeg" | "application/pdf" | null;
  label: string;
  zoom: number;
  rotation: number;
  onZoom: (delta: number) => void;
  onRotate: () => void;
  onReset: () => void;
}) {
  const [source, setSource] = useState<Source>({ state: "loading" });
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const frameRef = useRef<HTMLDivElement>(null);
  const isPdf = contentType === "application/pdf";

  const load = useCallback(async () => {
    setSource({ state: "loading" });
    setNatural(null);
    const answer = await requestViewLink(documentId).catch(() => ({ ok: false as const }));
    setSource(answer.ok ? { state: "ready", href: answer.href } : { state: "failed" });
  }, [documentId]);

  useEffect(() => {
    let cancelled = false;
    void requestViewLink(documentId)
      .catch(() => ({ ok: false as const }))
      .then((answer) => {
        if (!cancelled) setSource(answer.ok ? { state: "ready", href: answer.href } : { state: "failed" });
      });
    return () => {
      cancelled = true;
      setSource({ state: "loading" });
      setNatural(null);
    };
  }, [documentId]);

  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const measure = () => setFrame({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const size = natural && frame.width > 0 ? fitSize(frame, natural, zoom, rotation) : null;

  return (
    <section aria-label={t.doc.viewerLabel(label)} className="flex min-w-0 flex-col gap-3" data-testid="viewer">
      {!isPdf && (
        <div role="toolbar" aria-label={label} className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => onZoom(-ZOOM_STEP)} disabled={zoom <= ZOOM_MIN}>
            <ZoomOut aria-hidden className="size-4" />
            {t.viewer.zoomOut}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => onZoom(ZOOM_STEP)} disabled={zoom >= ZOOM_MAX}>
            <ZoomIn aria-hidden className="size-4" />
            {t.viewer.zoomIn}
          </Button>
          <Button variant="secondary" size="sm" onClick={onRotate}>
            <RotateCw aria-hidden className="size-4" />
            {t.viewer.rotate}
          </Button>
          <Button variant="ghost" size="sm" onClick={onReset} disabled={zoom === 1 && rotation === 0}>
            {t.viewer.reset}
          </Button>
          <span className="text-sm text-muted tabular-nums" aria-live="polite">
            {Math.round(zoom * 100)} %
          </span>
        </div>
      )}

      <div
        ref={frameRef}
        // Scrollable by keyboard when zoomed in; the picture itself is not focusable or draggable.
        tabIndex={0}
        role="group"
        aria-label={t.doc.viewerLabel(label)}
        onContextMenu={(event) => event.preventDefault()}
        className="relative flex h-[min(72dvh,52rem)] min-h-80 w-full overflow-auto rounded-card border border-line bg-ink/5 select-none"
      >
        {source.state === "loading" && (
          <p role="status" className="m-auto flex items-center gap-2 text-muted">
            <Loader2 aria-hidden className="size-5 animate-spin" />
            {messages.ui.loading}
          </p>
        )}
        {source.state === "failed" && (
          <div role="alert" className="m-auto flex max-w-sm flex-col items-center gap-3 p-4 text-center text-danger">
            <p className="font-medium">{t.doc.loadFailed}</p>
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw aria-hidden className="size-4" />
              {t.viewer.reload}
            </Button>
          </div>
        )}
        {source.state === "ready" && isPdf && (
          <object
            data={source.href}
            type="application/pdf"
            aria-label={t.doc.viewerLabel(label)}
            className="h-full w-full"
          >
            <p className="m-auto p-4 text-muted">{t.doc.pdfFallback}</p>
          </object>
        )}
        {source.state === "ready" && !isPdf && (
          <div
            className="relative m-auto shrink-0"
            style={size ? { width: size.box.width, height: size.box.height } : { width: "100%", height: "100%" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a private, signed, no-store address: the optimizer must never see it */}
            <img
              src={source.href}
              alt={t.doc.imageAlt(label)}
              draggable={false}
              onLoad={(event) =>
                setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
              }
              onError={() => setSource({ state: "failed" })}
              className="absolute top-1/2 left-1/2 max-w-none"
              style={{
                width: size?.image.width,
                height: size?.image.height,
                transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                opacity: size ? 1 : 0,
              }}
            />
          </div>
        )}
      </div>
      <p className="text-sm text-muted">{t.doc.noDownload}</p>
    </section>
  );
}
