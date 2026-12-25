import { openWorker } from "./early.ts";

openWorker(() => import("./worker.ts"));
