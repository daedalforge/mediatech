import Fastify from "fastify";
import cookie from "@fastify/cookie";
import { join } from "node:path";
import { authRoutes, requireAuth } from "./routes-auth.js";

const app = Fastify({ logger: true });

await app.register(cookie);
await app.register(authRoutes);

app.get("/api/me", { preHandler: requireAuth }, async (req, rep) => {
  rep.send({ user: req.user });
});

app.get("/", async (_req, rep) => {
  rep.type("text/html").send(indexHtml);
});

app.setNotFoundHandler(async (_req, rep) => {
  rep.code(404).type("text/html").send(notFoundHtml);
});

const indexHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mediatech</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 40rem; margin: 3rem auto; padding: 0 1rem; color: #1a1a1a; }
  h1 { font-size: 1.5rem; }
  form { display: grid; gap: .75rem; margin: 1.5rem 0; }
  input { padding: .5rem; font-size: 1rem; }
  button { padding: .5rem 1rem; font-size: 1rem; cursor: pointer; }
  #status { white-space: pre-wrap; background: #f5f5f5; padding: .75rem; border-radius: 4px; }
</style>
</head>
<body>
<h1>Mediatech</h1>
<p id="who">Loading…</p>
<form id="auth-form">
  <label>Email <input name="email" type="email" required autocomplete="email"></label>
  <label>Password <input name="password" type="password" required autocomplete="current-password" minlength="8"></label>
  <div>
    <button type="submit" data-mode="signup">Sign up</button>
    <button type="submit" data-mode="login">Log in</button>
    <button type="button" id="logout">Log out</button>
  </div>
</form>
<pre id="status"></pre>
<script>
  const form = document.getElementById("auth-form");
  const status = document.getElementById("status");
  const who = document.getElementById("who");

  async function call(url, body) {
    const res = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return res;
  }

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const mode = ev.submitter?.dataset.mode ?? "login";
    const data = Object.fromEntries(new FormData(form));
    const res = await call(mode === "signup" ? "/api/auth/signup" : "/api/auth/login", data);
    status.textContent = res.status + " " + JSON.stringify(await res.json());
    refresh();
  });

  document.getElementById("logout").addEventListener("click", async () => {
    const res = await call("/api/auth/logout", {});
    status.textContent = res.status + " " + JSON.stringify(await res.json());
    refresh();
  });

  async function refresh() {
    const res = await call("/api/auth/me");
    who.textContent = res.ok ? "Signed in as " + (await res.json()).user.email : "Not signed in";
  }
  refresh();
</script>
</body>
</html>`;

const notFoundHtml = "<h1>404</h1><p>Not found.</p>";

const port = Number(process.env["PORT"] ?? 3000);
await app.listen({ port, host: "127.0.0.1" });