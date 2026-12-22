#!/usr/bin/env node
import { fileURLToPath, pathToFileURL } from "node:url";

process.argv[1] = fileURLToPath(new URL("../../../shared/scripts/claude-capture.mjs", import.meta.url));
await import(pathToFileURL(process.argv[1]));
