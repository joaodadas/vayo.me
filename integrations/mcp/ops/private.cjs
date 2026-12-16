// Start the unchanged Next.js frontend behind Tailscale Serve on a private Unix socket.
const fs = require("node:fs");
const http = require("node:http");
const crypto = require("node:crypto");
const env = process.env;
const owner = env.OWNER_LOGIN;
const origin = new URL(env.PUBLIC_ORIGIN);
if (!owner || origin.protocol !== "https:" || !env.VAYO_OWNER_ID) throw Error("Missing private owner");
const db = JSON.parse(fs.readFileSync(env.CREDENTIALS_DIRECTORY + "/database", "utf8"));
const url = new URL("postgresql://" + db.host + ":" + db.port + "/" + db.database);
url.username = db.user;
url.password = db.password;
url.searchParams.set("sslmode", "verify-full");
env.DATABASE_URL = url.href;
env.VAYO_GATEWAY_PROOF = crypto.randomBytes(40).toString("hex");
env.BETTER_AUTH_SECRET = crypto.randomBytes(40).toString("hex");
env.BETTER_AUTH_URL = origin.origin;
env.CORS_ORIGIN = origin.origin;
const next = require("next");
const app = next({dev:false,hostname:origin.hostname,port:Number(origin.port)||443});
const handle = app.getRequestHandler();
const socket = "/run/vayo-joao/app.sock";
async function boot() {
  await app.prepare();
  if (fs.existsSync(socket)) fs.unlinkSync(socket);
  const server = http.createServer(async(req, res) => {
    const trusted = req.headers["tailscale-user-login"] === owner &&
      req.headers["x-forwarded-host"] === origin.host;
    if (!trusted || (!["GET", "HEAD"].includes(req.method) && req.headers.origin !== origin.origin)) {
      res.writeHead(403).end();
      return;
    }
    req.headers.host = origin.host;
    req.headers["x-forwarded-proto"] = "https";
    req.headers["x-vayo-private"] = env.VAYO_GATEWAY_PROOF;
    delete req.headers["tailscale-user-login"];
    delete req.headers["tailscale-user-name"];
    delete req.headers["tailscale-user-profile-pic"];
    const path = req.url.split("?")[0];
    if (path === "/" && !req.headers.cookie?.includes("vayo_logged_out=1")) {
      res.writeHead(302,{Location:"/bookmarks","Cache-Control":"private, no-store"}).end();
      return;
    }
    if (path === "/api/auth/sign-out" && req.method === "POST") {
      res.setHeader("Set-Cookie","vayo_logged_out=1; Path=/; Secure; HttpOnly; SameSite=Strict");
    }
    if (path === "/bookmarks") {
      res.setHeader("Set-Cookie","vayo_logged_out=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0");
    }
    if (path.startsWith("/api/auth/") && !["/api/auth/get-session","/api/auth/sign-out"].includes(path)) {
      res.writeHead(403, {"Content-Type":"application/json"}).end(JSON.stringify({message:"Use your private Tailscale access at /bookmarks."}));
      return;
    }
    try {await handle(req,res)} catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  server.listen(socket,()=>fs.chmodSync(socket,0o600));
}
boot().catch(e=>{console.error("Next failed to start",e.code||e.name);process.exit(1)});
