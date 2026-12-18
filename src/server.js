import http from "node:http";
import { readFile } from "node:fs/promises";
import { handleRequest } from "./agent/assistant.js";
import { Sentry } from "./instrument.js";

const PORT = process.env.PORT || 3000;
const MAX_BODY_SIZE = 1024 * 1024;

const publicFiles = {
  "/": {
    file: new URL("../public/index.html", import.meta.url),
    type: "text/html; charset=utf-8"
  },
  "/style.css": {
    file: new URL("../public/style.css", import.meta.url),
    type: "text/css; charset=utf-8"
  },
  "/app.js": {
    file: new URL("../public/app.js", import.meta.url),
    type: "text/javascript; charset=utf-8"
  }
};

const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, "http://localhost").pathname;
  if (req.method === "GET" && publicFiles[pathname]) {
    try {
      const { file, type } = publicFiles[pathname];
      const content = await readFile(file);

      res.writeHead(200, {
        "Content-Type": type
      });

      res.end(content);
    } catch (error) {
      console.error("Static file error:", error);

      res.writeHead(500, {
        "Content-Type": "text/plain; charset=utf-8"
      });

      res.end("Unable to load this page.");
    }

    return;
  }

  res.setHeader("Content-Type", "application/json");

  if (req.method === "GET" && pathname === "/api/health") {
    res.writeHead(200);
    res.end(JSON.stringify({
      status: "ok",
      application: "CJ DevMind AI",
      version: "0.1.0",
      timestamp: new Date().toISOString()
    }));
    return;
  }

  if (req.method === "POST" && pathname === "/api/assistant") {
    try {
      let body = "";

      for await (const chunk of req) {
        body += chunk;

        if (Buffer.byteLength(body) > MAX_BODY_SIZE) {
          res.writeHead(413);
          res.end(JSON.stringify({
            success: false,
            error: "Request body is too large."
          }));
          return;
        }
      }

      let request;

      try {
        request = JSON.parse(body);
      } catch {
        res.writeHead(400);
        res.end(JSON.stringify({
          success: false,
          error: "Invalid JSON request."
        }));
        return;
      }

      const result = await handleRequest(request);

      res.writeHead(result.success ? 200 : 400);
      res.end(JSON.stringify(result));
      return;

    } catch (error) {
      Sentry.captureException(error);
      console.error("Assistant request failed:", error);

      res.writeHead(500);
      res.end(JSON.stringify({
        success: false,
        error: "An internal server error occurred."
      }));
      return;
    }
  }

  res.writeHead(404);
  res.end(JSON.stringify({
    error: "Route not found."
  }));
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`CJ DevMind AI running on port ${PORT}`);
});
