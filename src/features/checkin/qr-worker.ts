/// <reference lib="webworker" />
import { decodeFrame } from "./qr-decode";

/** Receives frames from the camera loop and answers with the code found, or `null`. */
self.onmessage = (event: MessageEvent<{ id: number; data: Uint8ClampedArray; width: number; height: number }>) => {
  const { id, data, width, height } = event.data;
  self.postMessage({ id, text: decodeFrame(data, width, height) });
};
