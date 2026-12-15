"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { sec_door } from "@/messages/sections/door";

const messages = { door: sec_door } as const;

const t = messages.door.scan;

interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (options: { formats: string[] }) => BarcodeDetectorLike;
  }
}

type CameraState = "off" | "starting" | "on" | "denied" | "missing";

/**
 * Camera scanner (S21). The browser's own QR reader is used when there is one (fast, no download); otherwise the frames go to
 * a worker running jsQR, so the preview never freezes. Nothing is uploaded: the frames stay on the phone.
 * The same code twice in a row within 3 s is ignored (a held ticket is one pass).
 */
export function CameraScanner({ onToken, paused }: { onToken: (token: string) => void; paused: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraState>("off");
  const onTokenRef = useRef(onToken);
  const pausedRef = useRef(paused);
  useEffect(() => {
    onTokenRef.current = onToken;
    pausedRef.current = paused;
  });

  useEffect(() => {
    if (state !== "starting") return;
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let worker: Worker | null = null;
    let busy = false;
    let last = { text: "", at: 0 };

    const emit = (text: string) => {
      const now = Date.now();
      if (pausedRef.current || (text === last.text && now - last.at < 3000)) return;
      last = { text, at: now };
      onTokenRef.current(text);
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setState("missing");
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
          audio: false,
        });
        if (stopped || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        setState("on");
        const native = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!native) {
          worker = new Worker(new URL("./qr-worker.ts", import.meta.url));
          worker.onmessage = (e: MessageEvent<{ text: string | null }>) => {
            busy = false;
            if (e.data.text) emit(e.data.text);
          };
        }
        timer = window.setInterval(async () => {
          const el = video.current;
          if (busy || !el || el.readyState < 2 || pausedRef.current) return;
          busy = true;
          try {
            if (native) {
              const codes = await native.detect(el);
              const first = codes[0]?.rawValue;
              if (first) emit(first);
              busy = false;
            } else if (ctx && worker) {
              const scale = Math.min(1, 640 / el.videoWidth);
              canvas.width = Math.round(el.videoWidth * scale);
              canvas.height = Math.round(el.videoHeight * scale);
              ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
              const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
              worker.postMessage({ id: 0, data: image.data, width: image.width, height: image.height }, [
                image.data.buffer,
              ]);
            } else busy = false;
          } catch {
            busy = false;
          }
        }, 140);
      } catch (error) {
        const name = error instanceof DOMException ? error.name : "";
        setState(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "missing");
      }
    })();

    return () => {
      stopped = true;
      if (timer) window.clearInterval(timer);
      worker?.terminate();
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [state]);

  const running = state === "starting" || state === "on";
  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-ink">
        <video ref={video} muted playsInline aria-label={t.cameraLabel} className="size-full object-cover" />
        {state === "on" && (
          <div aria-hidden className="pointer-events-none absolute inset-[12%] rounded-3xl border-4 border-lime/90" />
        )}
        {state === "on" && (
          <p className="absolute inset-x-0 bottom-3 text-center text-sm font-semibold text-white">{t.aim}</p>
        )}
      </div>
      {state === "denied" && <p role="alert">{t.cameraDenied}</p>}
      {state === "missing" && <p role="alert">{t.cameraMissing}</p>}
      <Button
        variant={running ? "secondary" : "primary"}
        size="lg"
        block
        onClick={() => setState(running ? "off" : "starting")}
      >
        {running ? t.cameraOff : t.cameraOn}
      </Button>
    </div>
  );
}
