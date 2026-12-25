import { openWorker } from "../kit/early.ts";

openWorker(() => import("./packer.ts"));
