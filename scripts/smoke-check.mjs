#!/usr/bin/env node
// Post-deploy/public smoke check. Usage: node scripts/smoke-check.mjs [baseUrl]

const baseUrl = (process.argv[2] ?? "http://localhost:3000").replace(/\/+$/, "");
const timeoutMs = 10_000;

const publicPages = [
  "/",
  "/signin",
  "/terms",
  "/privacy",
  "/guidelines",
  "/safety",
  "/reporting",
  "/retention",
  "/contact",
];

const protectedRedirects = ["/home", "/profile", "/zones", "/quests", "/activities", "/radar"];

async function fetchWithTimeout(path, options = {}) {
  return fetch(`${baseUrl}${path}`, {
    redirect: "manual",
    signal: AbortSignal.timeout(timeoutMs),
    ...options,
  });
}

async function checkHealth(results) {
  const response = await fetchWithTimeout("/api/v1/health");
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  const ok =
    response.status === 200 && body?.data?.status === "ok" && body?.data?.checks?.database === "ok";
  results.push({
    name: "GET /api/v1/health",
    ok,
    detail: ok
      ? "status ok, database ok"
      : `status ${response.status}, body ${JSON.stringify(body)}`,
  });
}

async function checkPublicPage(path, results) {
  const response = await fetchWithTimeout(path);
  const contentType = response.headers.get("content-type") ?? "";
  const ok = response.status === 200 && contentType.includes("text/html");
  results.push({
    name: `GET ${path}`,
    ok,
    detail: ok ? "200 HTML" : `status ${response.status}, content-type ${contentType}`,
  });
}

async function checkProtectedRedirect(path, results) {
  const response = await fetchWithTimeout(path);
  const location = response.headers.get("location") ?? "";
  const ok = [302, 303, 307, 308].includes(response.status) && location.includes("/signin");
  results.push({
    name: `GET ${path} (signed out)`,
    ok,
    detail: ok
      ? `${response.status} -> ${location}`
      : `status ${response.status}, location ${location}`,
  });
}

const results = [];

try {
  await checkHealth(results);
  for (const path of publicPages) await checkPublicPage(path, results);
  for (const path of protectedRedirects) await checkProtectedRedirect(path, results);
} catch (error) {
  results.push({
    name: "smoke runner",
    ok: false,
    detail: error instanceof Error ? error.message : String(error),
  });
}

for (const result of results) {
  console.log(`${result.ok ? "PASS" : "FAIL"}  ${result.name} — ${result.detail}`);
}

const failed = results.filter((result) => !result.ok).length;
console.log(
  `\nSmoke check: ${results.length - failed}/${results.length} passed against ${baseUrl}`,
);
if (failed > 0) process.exit(1);
