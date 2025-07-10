import { Immutable, MessageEvent, PanelExtensionContext } from "@foxglove/extension";
import { ReactElement, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

function isKeyFrame(buf: Uint8Array): boolean {
  // Look for IDR (type 5) or SPS/PPS (7/8) NALs to mark ‘key’
  for (let i = 0; i + 4 < buf.length; i++) {
    if (buf[i] === 0 && buf[i + 1] === 0 && (buf[i + 2] === 1 || (buf[i + 2] === 0 && buf[i + 3] === 1))) {
      const nalType = buf[i + 3 + (buf[i + 2] === 0 ? 1 : 0)]! & 0x1f;
      if (nalType === 5 || nalType === 7 || nalType === 8) return true;
    }
  }
  return false;
}


function H264VideoPanel({ context }: { context: PanelExtensionContext }): ReactElement {
  const [messages, setMessages] = useState<Immutable<MessageEvent[]>>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const decoderRef = useRef<VideoDecoder | null>(null);

  // 1. Subscribe and collect messages
  useLayoutEffect(() => {
    context.onRender = (state, done) => {
      setMessages(state.currentFrame);
      done();
    };
    context.watch("currentFrame");
    context.subscribe(["camera"]);
  }, [context]);

  // 2. Create and configure decoder once
  useEffect(() => {
    const init = async () => {
    if (!("VideoDecoder" in window)) return;
    decoderRef.current = new VideoDecoder({
      output: (frame) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = frame.codedWidth;
        canvas.height = frame.codedHeight;
        canvas.getContext("2d")?.drawImage(frame, 0, 0);
        frame.close();
      },
      error: (e) => console.error(e),
    });
    const cfg: VideoDecoderConfig = {
      codec: "avc1.42E01E",          // Baseline, level 3.0: common for ROS cameras
    };

    const { supported, config } = await VideoDecoder.isConfigSupported(cfg);
    console.log("Supported?", supported, config);
    if (!supported) {
      console.error("WebCodecs does not recognise this H.264 profile");
      return;
    }
    decoderRef.current.configure(config!);
    return () => {
      const decoder = decoderRef.current;
      if (decoder && decoder.state !== "closed") {
        decoder.close();
      }
    };
    }
    init();
  }, []);

  // 3. Feed every new CompressedVideo frame
  useEffect(() => {
    if (!messages || !decoderRef.current) return;
    for (const m of messages) {
      if (m.topic !== "camera") continue;
      const { data, timestamp } = m.message as {
        data: Uint8Array;
        timestamp: { sec: number; nsec: number };
      };
      const chunk = new EncodedVideoChunk({
        type: isKeyFrame(data) ? "key" : "delta",
        timestamp: timestamp.sec * 1_000_000 + Math.round(timestamp.nsec / 1_000),
        data,
      });
      decoderRef.current.decode(chunk);
    }
  }, [messages]);

  return (
    <div style={{ padding: "1rem" }}>
      <h2>H.264 Video Panel</h2>
      <canvas ref={canvasRef} style={{ maxWidth: "100%" }} />
    </div>
  );
}

export function initExamplePanel(context: PanelExtensionContext): () => void {
  const root = createRoot(context.panelElement);
  root.render(<H264VideoPanel context={context} />);

  // Return a function to run when the panel is removed
  return () => {
    root.unmount();
  };
}
