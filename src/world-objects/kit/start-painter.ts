import { openWorker } from "./early.ts";

openWorker(() => import("./painter.ts"));
