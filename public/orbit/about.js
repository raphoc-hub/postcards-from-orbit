// How it works: one page of plain facts. The last limit says which copy this is.
import { STATIC_COPY, RUN, mountRunSwitch, liveLink } from "./lib.js";

mountRunSwitch();
document.getElementById("copyNote").textContent = STATIC_COPY
  ? RUN.id === "real"
    ? "This copy opens on the real campaign of 4 December 2026, recorded and read-only: real models, real answers, real costs. The sample run (stand-in models) is one click away."
    : "This copy shows the sample run: real buildings, stand-in models, read-only. The real campaign is one click away."
  : "On this server the screens follow the campaign live, and /setup holds the key, the sources and the limits. The public copy shows the campaign recorded, read-only.";
liveLink(document.getElementById("copyNote"), " The live system, where the team runs the agent:");
