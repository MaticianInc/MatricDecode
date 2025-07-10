import { Immutable, MessageEvent, PanelExtensionContext } from "@foxglove/extension";
import { ReactElement, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

interface CameraMessage {
  image_metadata?: {
    exposure_settings?: {
      items?: Array<{
        exposure_controls?: {
          gain?: number;
          exposure_time?: number;
          ir_illumination?: number;
        };
      }>;
    };
  };
}

export function ExposureGainPanel({
  context,
}: {
  context: PanelExtensionContext;
}): ReactElement {
  const currentGainRef = useRef<number>(0);
  const currentExposureTimeRef = useRef<number>(0);
  const currentIrIlluminationRef = useRef<number>(0);
  const [messages, setMessages] = useState<Immutable<MessageEvent[]>>();

  // Subscribe to messages and set up render callback
  useLayoutEffect(() => {
    context.onRender = (state, done) => {
      setMessages(state.currentFrame);
      done();
    };
    context.watch("currentFrame");
    context.subscribe(["camera"]);
  }, [context]);

  // Process messages when they change
  useEffect(() => {
    if (!messages) return;
    
    for (const m of messages) {
      if (m.topic !== "camera") continue;
      
      const message = m.message as CameraMessage;
      console.log(message.image_metadata);
      const gain = message.image_metadata?.exposure_settings?.items?.[0]?.exposure_controls?.gain;
      if (typeof gain === "number") {
        currentGainRef.current = gain;
      }
      const exposureTime = message.image_metadata?.exposure_settings?.items?.[0]?.exposure_controls?.exposure_time;
      if (typeof exposureTime === "number") {
        currentExposureTimeRef.current = exposureTime;
      }
      const irIllumination = message.image_metadata?.exposure_settings?.items?.[0]?.exposure_controls?.ir_illumination;
      if (typeof irIllumination === "number") {
        currentIrIlluminationRef.current = irIllumination;
      }
    }
  }, [messages]);

  return <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "1rem" }}>
    <h1>Gain: {currentGainRef.current}</h1>
    <h1>Exposure Time: {currentExposureTimeRef.current}</h1>
    <h1>IR Illumination: {currentIrIlluminationRef.current} lux</h1>
  </div>;
}

export function initExposureGainPanel(context: PanelExtensionContext): () => void {
  const root = createRoot(context.panelElement);
  root.render(<ExposureGainPanel context={context} />);

  // Return a function to run when the panel is removed
  return () => {
    root.unmount();
  };
}