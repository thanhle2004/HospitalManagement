import { BrowserQRCodeReader, type IScannerControls } from "@zxing/browser";

// Own the stream before decoding so cleanup also covers a pending video play.
export async function startCamera(video: HTMLVideoElement, onToken: (token: string) => void, signal: AbortSignal) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    // The UI localizes this case by its name; the message is for logs only.
    throw Object.assign(new Error("Camera requires a trusted HTTPS origin."), { name: "InsecureContextError" });
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" } } });
  let controls: IScannerControls | undefined;
  const stop = () => {
    controls?.stop();
    stream.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  };
  if (signal.aborted) { stop(); return stop; }
  signal.addEventListener("abort", stop, { once: true });
  try {
    controls = await new BrowserQRCodeReader().decodeFromStream(stream, video, (result) => {
      if (result && !signal.aborted) onToken(result.getText());
    });
    if (signal.aborted) stop();
    return stop;
  } catch (error) { stop(); throw error; }
}
