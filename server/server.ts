import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_FILE = path.join(
  __dirname,
  "questions",
  "merged_problems.json"
);

type Problem = {
  title: string;
  problem_id?: string;
  frontend_id?: string;
  problem_slug?: string;
  difficulty?: string;
  description?: string;
};

function loadProblems(): Problem[] {
  const raw = fs.readFileSync(
    DATA_FILE,
    "utf-8"
  );

  const parsed = JSON.parse(raw);

  if (Array.isArray(parsed)) {
    return parsed as Problem[];
  }

  if (parsed && Array.isArray(parsed.questions)) {
    return parsed.questions as Problem[];
  }

  return [];
}

const problemsCache = loadProblems();

function normalizeQuery(q: string) {
  return q.trim().toLowerCase();
}

function getProblemNumber(p: Problem) {
  return (p.frontend_id ?? p.problem_id ?? "").trim();
}

function suggestProblems(query: string, limit: number) {
  const q = normalizeQuery(query);
  if (!q) return [];

  const numericPrefixMatch = q.match(/^\d+/);
  const qNum = numericPrefixMatch?.[0];

  const scored: Array<{ score: number; p: Problem }> = [];

  for (const p of problemsCache) {
    const title = (p.title ?? "").toLowerCase();
    const num = getProblemNumber(p);

    let score = 0;

    if (qNum && num) {
      if (num === qNum) score += 1000;
      else if (num.startsWith(qNum)) score += 200;
    }

    if (title === q) score += 500;
    else if (title.startsWith(q)) score += 120;
    else if (title.includes(q)) score += 60;

    if (score > 0) scored.push({ score, p });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;

    const aNum = parseInt(getProblemNumber(a.p) || "0", 10);
    const bNum = parseInt(getProblemNumber(b.p) || "0", 10);
    if (aNum !== bNum) return aNum - bNum;

    return (a.p.title ?? "").localeCompare(b.p.title ?? "");
  });

  return scored.slice(0, Math.max(1, limit)).map(({ p }) => ({
    title: p.title,
    frontend_id: p.frontend_id ?? p.problem_id,
    problem_slug: p.problem_slug,
    difficulty: p.difficulty,
  }));
}

const server = http.createServer(
  (req, res) => {
    try {
      res.setHeader(
        "Access-Control-Allow-Origin",
        "*"
      );

      if (!req.url) {
        res.writeHead(400);
        res.end();
        return;
      }

      const url = new URL(
        req.url,
        `http://${req.headers.host}`
      );

      const problems = problemsCache;

      if (
        req.method === "GET" &&
        url.pathname === "/problems"
      ) {
        res.writeHead(200, {
          "Content-Type":
            "application/json"
        });

        res.end(
          JSON.stringify(problems)
        );

        return;
      }

      if (
        req.method === "GET" &&
        url.pathname === "/suggest"
      ) {
        const q = url.searchParams.get("q") ?? "";
        const limitRaw = url.searchParams.get("limit") ?? "10";
        const limit = Math.max(1, Math.min(50, Number(limitRaw) || 10));

        const suggestions = suggestProblems(q, limit);

        res.writeHead(200, {
          "Content-Type": "application/json",
        });

        res.end(JSON.stringify({ q, suggestions }));
        return;
      }

      if (
        req.method === "GET" &&
        url.pathname.startsWith(
          "/problems/"
        )
      ) {
        const rawId =
          url.pathname.split("/")[2] ?? "";
        const id = decodeURIComponent(rawId);

        const problem =
          problems.find((p: any) => {
            return (
              p.problem_id === id ||
              p.frontend_id === id ||
              p.problem_slug === id ||
              p.title.toLowerCase() ===
                id.toLowerCase()
            );
          });

        if (!problem) {
          res.writeHead(404);

          res.end(
            JSON.stringify({
              error:
                "Problem not found"
            })
          );

          return;
        }

        res.writeHead(200, {
          "Content-Type":
            "application/json"
        });

        res.end(
          JSON.stringify(problem)
        );

        return;
      }

      res.writeHead(404);
      res.end();
    } catch (err) {
      res.writeHead(500);

      res.end(
        JSON.stringify({
          error:
            (err as Error).message
        })
      );
    }
  }
);

server.listen(5000, () => {
  console.log(
    "Server running on port 5000"
  );
});