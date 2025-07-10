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

// const HEIGHT_SRC = 6800;
const WIDTH_SRC = 1120;
const CAM_H = 1360;
const CAM_W = 1120;
const PATTERN = 4;
const TILE_H = CAM_H / PATTERN;
const TILE_W = CAM_W / PATTERN;

/**
 * Convert ImageData (RGBA) of one 1120×6800 tiled frame
 * into an array[5] of Uint8ClampedArray for five 1120×1360 frames.
 */
export function untileRGBA(src: ImageData): Uint8ClampedArray[] {
  const dst = Array.from({ length: 5 }, () => new Uint8ClampedArray(CAM_W * CAM_H * 4));

  const s = src.data;
  for (let cam = 0; cam < 5; cam++) {
    const d = dst[cam];
    for (let r = 0; r < CAM_H; r++) {
      const blockRow = r & 3;                // r % 4
      const rowBase  = Math.floor(r / 4);

      for (let c = 0; c < CAM_W; c++) {
        const blockCol = c & 3;              // c % 4
        const colBase  = Math.floor(c / 4);

        const srcR = cam * CAM_H + blockRow * TILE_H + rowBase;
        const srcC = blockCol * TILE_W + colBase;

        const si = (srcR * WIDTH_SRC + srcC) << 2;        // *4
        const di = (r * CAM_W + c) << 2;

        d![di    ] = s[si    ]!;
        d![di + 1] = s[si + 1]!;
        d![di + 2] = s[si + 2]!;
        d![di + 3] = 255;       // opaque
      }
    }
  }
  return dst;
}

function H264VideoPanel({ context }: { context: PanelExtensionContext }): ReactElement {
  const [messages, setMessages] = useState<Immutable<MessageEvent[]>>();
  const decoderRef = useRef<VideoDecoder | null>(null);
  const canvases = Array.from({ length: 5 }, () => useRef<HTMLCanvasElement>(null));
  const [gotKey, setGotKey] = useState(false);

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
        // 1. draw tiled frame to hidden canvas
          tmp.width  = frame.codedWidth;
          tmp.height = frame.codedHeight;
          tctx.drawImage(frame, 0, 0);

          // 2. untile into five RGBA planes
          const planes = untileRGBA(tctx.getImageData(0, 0, tmp.width, tmp.height));

          // 3. blit each plane into its own visible canvas
          planes.forEach((pix, i) => {
            const cv = canvases[i]!.current;
            if (!cv) return;
            cv.width  = CAM_W;   // 1120
            cv.height = CAM_H;   // 1360
            cv.getContext("2d")!.putImageData(
              new ImageData(pix, CAM_W, CAM_H),
              0,
              0
            );
          });

        frame.close();
      },
      error: (e) => console.error(e),
    });
    const cfg: VideoDecoderConfig = {
      codec: "avc1.42E01E",          // Baseline, level 3.0: common for ROS cameras
    };
    const tmp = document.createElement("canvas");
    const tctx = tmp.getContext("2d")!;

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
      const isKey = isKeyFrame(data);
      if (!gotKey && !isKey) continue;
      setGotKey(true);
      const chunk = new EncodedVideoChunk({
        type: isKey ? "key" : "delta",
        timestamp: timestamp.sec * 1_000_000 + Math.round(timestamp.nsec / 1_000),
        data,
      });
      console.log("Decoding");
      decoderRef.current.decode(chunk);
    }
  }, [messages]);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8, padding: "1rem" }}>
      {canvases.map((ref, i) => (
        <div 
          key={i} 
          style={{ 
            width: "100%", 
            aspectRatio: "1360/1120", // Swapped because of rotation: CAM_H/CAM_W
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            border: "1px solid #555",
            overflow: "hidden"
          }}
        >
          <canvas 
            ref={ref} 
            style={{ 
              maxWidth: "100%",
              maxHeight: "100%",
              transform: "rotate(-90deg)",
              transformOrigin: "center"
            }} 
          />
        </div>
      ))}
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
