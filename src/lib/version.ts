import { createRequire } from "node:module";

/** The version in package.json, so it can't fall out of step with a release. */
export const VERSION: string = createRequire(import.meta.url)("../../package.json").version;
