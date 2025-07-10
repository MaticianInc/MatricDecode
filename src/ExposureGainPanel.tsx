import { Immutable, MessageEvent, PanelExtensionContext } from "@foxglove/extension";
import { ReactElement, useEffect, useLayoutEffect, useState } from "react";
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

interface DataPoint {
  timestamp: number;
  value: number;
}

interface SimpleChartProps {
  data: DataPoint[];
  title: string;
  min: number;
  max: number;
  unit?: string;
}

function SimpleChart({ data, title, min, max, unit = "" }: SimpleChartProps): ReactElement {
  const width = 400;
  const height = 150;
  const padding = 40;
  const chartWidth = width - 2 * padding;
  const chartHeight = height - 2 * padding;

  // Keep only the last 50 points for performance
  const displayData = data.slice(-50);

  if (displayData.length < 2) {
    return (
      <div style={{ marginBottom: 20 }}>
        <h3>{title}</h3>
        <svg width={width} height={height} style={{ border: "1px solid #ccc" }}>
          <text x={width / 2} y={height / 2} textAnchor="middle" fill="#666">
            Waiting for data...
          </text>
        </svg>
      </div>
    );
  }

  const points = displayData.map((point, index) => {
    const x = padding + (index / (displayData.length - 1)) * chartWidth;
    const y = padding + chartHeight - ((point.value - min) / (max - min)) * chartHeight;
    return `${x},${y}`;
  }).join(" ");

  const currentValue = displayData[displayData.length - 1]!.value;

  return (
    <div style={{ marginBottom: 20 }}>
      <h3>{title}: {currentValue.toFixed(3)}{unit}</h3>
      <svg width={width} height={height} style={{ border: "1px solid #ccc" }}>
        {/* Grid lines */}
        <defs>
          <pattern id={`grid-${title}`} width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#f0f0f0" strokeWidth="1"/>
          </pattern>
        </defs>
        <rect width={width} height={height} fill={`url(#grid-${title})`} />
        
        {/* Axes */}
        <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="#333" strokeWidth="1" />
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#333" strokeWidth="1" />
        
        {/* Y-axis labels */}
        <text x={padding - 5} y={padding + 5} textAnchor="end" fontSize="12" fill="#666">
          {max.toFixed(3)}
        </text>
        <text x={padding - 5} y={height - padding + 5} textAnchor="end" fontSize="12" fill="#666">
          {min.toFixed(3)}
        </text>
        
        {/* Data line */}
        <polyline
          points={points}
          fill="none"
          stroke="#007acc"
          strokeWidth="2"
        />
        
        {/* Data points */}
        {displayData.map((point, index) => {
          const x = padding + (index / (displayData.length - 1)) * chartWidth;
          const y = padding + chartHeight - ((point.value - min) / (max - min)) * chartHeight;
          return (
            <circle
              key={index}
              cx={x}
              cy={y}
              r="2"
              fill="#007acc"
            />
          );
        })}
      </svg>
    </div>
  );
}

export function ExposureGainPanel({
  context,
}: {
  context: PanelExtensionContext;
}): ReactElement {
  const [messages, setMessages] = useState<Immutable<MessageEvent[]>>();
  const [gainData, setGainData] = useState<DataPoint[]>([]);
  const [exposureData, setExposureData] = useState<DataPoint[]>([]);
  const [irData, setIrData] = useState<DataPoint[]>([]);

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
      const timestamp = Date.now();
      
      const gain = message.image_metadata?.exposure_settings?.items?.[0]?.exposure_controls?.gain;
      if (typeof gain === "number") {
        setGainData(prev => [...prev, { timestamp, value: gain }]);
      }
      
      const exposureTime = message.image_metadata?.exposure_settings?.items?.[0]?.exposure_controls?.exposure_time;
      if (typeof exposureTime === "number") {
        setExposureData(prev => [...prev, { timestamp, value: exposureTime }]);
      }
      
      const irIllumination = message.image_metadata?.exposure_settings?.items?.[0]?.exposure_controls?.ir_illumination;
      if (typeof irIllumination === "number") {
        setIrData(prev => [...prev, { timestamp, value: irIllumination }]);
      }
    }
  }, [messages]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "1rem" }}>
      <SimpleChart 
        data={gainData} 
        title="Gain" 
        min={1} 
        max={8} 
        unit=""
      />
      <SimpleChart 
        data={exposureData} 
        title="Exposure Time" 
        min={0.001} 
        max={0.02} 
        unit="s"
      />
      <SimpleChart 
        data={irData} 
        title="IR Illumination" 
        min={0} 
        max={1} 
        unit=" lux"
      />
    </div>
  );
}

export function initExposureGainPanel(context: PanelExtensionContext): () => void {
  const root = createRoot(context.panelElement);
  root.render(<ExposureGainPanel context={context} />);

  // Return a function to run when the panel is removed
  return () => {
    root.unmount();
  };
}