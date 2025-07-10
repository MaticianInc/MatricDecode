import { ExtensionContext } from "@foxglove/extension";

import { initExamplePanel } from "./ExamplePanel";
import { initExposureGainPanel } from "./ExposureGainPanel";

export function activate(extensionContext: ExtensionContext): void {
  extensionContext.registerPanel({ name: "H.264 Video Panel", initPanel: initExamplePanel });
  extensionContext.registerPanel({ name: "Exposure Gain Panel", initPanel: initExposureGainPanel });
}
