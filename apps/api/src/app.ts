import { workerApi } from "./builds.js";
import express from "express";
import type { ErrorRequestHandler } from "express";
import helmet from "helmet";
import cors from "cors";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { ApiResult, Health } from "@appdock/contracts";
import type { Config } from "./config.js";

import { customerRouter } from "./customer.js";
import type { openFirebase } from "./firebase.js";

export const healthQuery = z.object({}).strict();

export function createApi(
  config: Config,
  firebase: Health["firebase"],
  services: Awaited<ReturnType<typeof openFirebase>> = null,
) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet(), cors({ origin: config.WEB_ORIGIN }));
  app.use((req, res, next) => {
    const requestId = randomUUID();
    res.set("X-Request-Id", requestId);
    res.on("finish", () =>
      console.info(
        JSON.stringify({
          requestId,
          method: req.method,
          status: res.statusCode,
        }),
      ),
    );
    next();
  });
  const api = express.Router();
  api.get("/health", (req, res) => {
    healthQuery.parse(req.query);
    res.set("Cache-Control", "no-store").json({
      ok: true,
      data: { service: "appdock-api", firebase },
    } satisfies ApiResult<Health>);
  });
  api.use("/worker", workerApi(services));
  api.use("/customer", customerRouter(services));
  app.use("/api", api);
  app.use((_req, res) =>
    res.status(404).json({
      ok: false,
      error: { code: "NOT_FOUND", message: "Endpoint not found." },
    }),
  );
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    const invalid =
      error instanceof z.ZodError ||
      error.type === "entity.parse.failed" ||
      error.type === "entity.too.large";
    res.status(invalid ? 400 : 500).json({
      ok: false,
      error: invalid
        ? { code: "INVALID_REQUEST", message: "Invalid request parameters." }
        : {
            code: "INTERNAL_ERROR",
            message: "Request could not be completed.",
          },
    });
  };
  app.use(errors);
  return app;
}
