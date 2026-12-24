import Fastify from "fastify";
import cookie from "@fastify/cookie";
import staticPlugin from "@fastify/static";
import { fileURLToPath } from "node:url";
import { authRoutes, requireAuth } from "./routes-auth.js";

const app = Fastify({ logger: true });

await app.register(cookie);
await app.register(authRoutes);

const publicDir = fileURLToPath(new URL("../public/", import.meta.url));

app.get("/api/me", { preHandler: requireAuth }, async (req, rep) => {
  rep.send({ user: req.user });
});

await app.register(staticPlugin, { root: publicDir, index: ["login.html"] });

app.setNotFoundHandler(async (_req, rep) => {
  rep.code(404).type("text/html").send(notFoundHtml);
});

const notFoundHtml = "<h1>404</h1><p>Not found.</p>";

const port = Number(process.env["PORT"] ?? 3000);
await app.listen({ port, host: "127.0.0.1" });