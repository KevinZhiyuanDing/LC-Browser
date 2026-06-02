import { useEffect, useMemo, useRef, useState } from "react";

function App() {
  const [search, setSearch] =
    useState("");

  const [problem, setProblem] =
    useState<any>(null);

  const [error, setError] =
    useState("");

  const [suggestions, setSuggestions] = useState<
    Array<{
      title: string;
      frontend_id?: string;
      problem_slug?: string;
      difficulty?: string;
    }>
  >([]);

  const [isSuggestOpen, setIsSuggestOpen] =
    useState(false);

  const [activeIdx, setActiveIdx] =
    useState<number>(-1);

  const abortRef = useRef<AbortController | null>(
    null
  );

  const suppressSuggestOnceRef = useRef(false);

  const problemAbortRef = useRef<AbortController | null>(
    null
  );

  const problemReqSeqRef = useRef(0);

  const searchTrimmed = useMemo(
    () => search.trim(),
    [search]
  );

  const [showTopics, setShowTopics] =
    useState(false);

  const [showHints, setShowHints] =
    useState(false);

  function sanitizeHtml(input: string) {
    // Local dataset, but still strip the obvious unsafe bits.
    return input
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
      .replace(/\son\w+="[^"]*"/gi, "")
      .replace(/\son\w+='[^']*'/gi, "");
  }

  async function findProblem(query?: string) {
    setError("");

    const q = (query ?? search).trim();
    if (!q) return;

    try {
      problemAbortRef.current?.abort();
      const ctrl = new AbortController();
      problemAbortRef.current = ctrl;
      const reqSeq = ++problemReqSeqRef.current;

      const response = await fetch(
        `http://localhost:5000/problems/${encodeURIComponent(
          q
        )}`
        ,
        { signal: ctrl.signal }
      );

      if (!response.ok) {
        throw new Error(
          "Problem not found"
        );
      }

      const data =
        await response.json();

      // Only allow the latest request to update UI.
      if (reqSeq !== problemReqSeqRef.current) return;

      setProblem(data);
      setIsSuggestOpen(false);
      setShowTopics(false);
      setShowHints(false);
    } catch (err) {
      if ((err as any)?.name === "AbortError")
        return;

      setProblem(null);

      setError(
        (err as Error).message
      );
    }
  }

  useEffect(() => {
    if (suppressSuggestOnceRef.current) {
      suppressSuggestOnceRef.current = false;
      return;
    }

    const q = searchTrimmed;

    if (!q) {
      setSuggestions([]);
      setActiveIdx(-1);
      setIsSuggestOpen(false);
      return;
    }

    const handle = window.setTimeout(async () => {
      try {
        abortRef.current?.abort();
        const ctrl = new AbortController();
        abortRef.current = ctrl;

        const res = await fetch(
          `http://localhost:5000/suggest?q=${encodeURIComponent(
            q
          )}&limit=10`,
          { signal: ctrl.signal }
        );
        if (!res.ok) return;

        const data = (await res.json()) as {
          suggestions: Array<{
            title: string;
            frontend_id?: string;
            problem_slug?: string;
            difficulty?: string;
          }>;
        };

        setSuggestions(data.suggestions ?? []);
        setActiveIdx(-1);
        setIsSuggestOpen(true);
      } catch (e) {
        if ((e as any)?.name === "AbortError")
          return;
      }
    }, 150);

    return () => window.clearTimeout(handle);
  }, [searchTrimmed]);

  function applySuggestion(idx: number) {
    const s = suggestions[idx];
    if (!s) return;

    const query = s.frontend_id || s.problem_slug || s.title;
    // Keep the input "human" (title), but search by id/slug.
    suppressSuggestOnceRef.current = true;
    setSearch(s.title);
    setIsSuggestOpen(false);
    setSuggestions([]);
    setActiveIdx(-1);
    void findProblem(query);
  }

  return (
    <div
      style={{
        maxWidth: 900,
        margin: "40px auto",
        padding: "0 16px",
        fontFamily:
          "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
        color: "#111827"
      }}
    >
      <h1>
        LeetCode Browser
      </h1>

      <div style={{ position: "relative" }}>
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setIsSuggestOpen(true);
          }}
          onFocus={() => {
            if (searchTrimmed) setIsSuggestOpen(true);
          }}
          onBlur={() => {
            window.setTimeout(() => {
              setIsSuggestOpen(false);
            }, 120);
          }}
          onKeyDown={(e) => {
            if (!isSuggestOpen || !suggestions.length) {
              if (e.key === "Enter") void findProblem();
              return;
            }

            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIdx((i) =>
                Math.min(i + 1, suggestions.length - 1)
              );
              return;
            }

            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIdx((i) => Math.max(i - 1, 0));
              return;
            }

            if (e.key === "Enter") {
              e.preventDefault();
              if (activeIdx >= 0) applySuggestion(activeIdx);
              else void findProblem();
              return;
            }

            if (e.key === "Escape") {
              setIsSuggestOpen(false);
              setActiveIdx(-1);
              return;
            }
          }}
          placeholder="Search by number (e.g. 1) or title (e.g. Two Sum)"
          style={{
            width: "100%",
            padding: "10px 12px",
            border: "1px solid #d1d5db",
            borderRadius: 10,
            outline: "none",
          }}
        />

        {isSuggestOpen && suggestions.length > 0 && (
          <div
            style={{
              position: "absolute",
              top: "100%",
              left: 0,
              right: 0,
              background: "white",
              border: "1px solid #ddd",
              borderTop: "none",
              maxHeight: 280,
              overflowY: "auto",
              zIndex: 10,
            }}
          >
            {suggestions.map((s, idx) => {
              const num = s.frontend_id ? `#${s.frontend_id}` : "";
              const diff = s.difficulty ? ` · ${s.difficulty}` : "";
              const isActive = idx === activeIdx;

              return (
                <div
                  key={`${s.frontend_id ?? s.problem_slug ?? s.title}-${idx}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applySuggestion(idx)}
                  onMouseEnter={() => setActiveIdx(idx)}
                  style={{
                    padding: "8px 10px",
                    cursor: "pointer",
                    background: isActive ? "#f3f4f6" : "white",
                    borderBottom: "1px solid #eee",
                    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
                  }}
                >
                  <div style={{ fontWeight: 600 }}>
                    {num} {s.title}
                  </div>
                  <div style={{ fontSize: 12, color: "#666" }}>
                    {s.problem_slug ?? ""}{diff}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <button
        onClick={() => void findProblem()}
        style={{
          marginTop: 10,
          padding: "10px 14px",
          borderRadius: 10,
          border: "1px solid #d1d5db",
          background: "#111827",
          color: "white",
          cursor: "pointer",
        }}
      >
        Search
      </button>

      {error && (
        <p style={{ color: "#b91c1c" }}>{error}</p>
      )}

      {problem && (
        <div
          style={{
            marginTop: 18,
            border: "1px solid #e5e7eb",
            borderRadius: 14,
            padding: 16,
            background: "white",
            boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
          }}
        >
          <h2>
            {problem.title}
          </h2>

          <p>
            Difficulty:
            {" "}
            {
              problem.difficulty
            }
          </p>

          <div
            style={{
              lineHeight: 1.55,
              whiteSpace: "pre-wrap",
            }}
            dangerouslySetInnerHTML={{
              __html: sanitizeHtml(problem.description ?? ""),
            }}
          />

          {Array.isArray(problem.constraints) &&
            problem.constraints.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <h3 style={{ marginBottom: 6, fontSize: 14 }}>
                  Constraints
                </h3>
                <ul style={{ marginTop: 0, paddingLeft: 18 }}>
                  {problem.constraints.map((c: string, i: number) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

          {Array.isArray(problem.topics) &&
            problem.topics.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <button
                  onClick={() => setShowTopics((v) => !v)}
                  style={{
                    marginBottom: 6,
                    padding: "6px 10px",
                    borderRadius: 10,
                    border: "1px solid #d1d5db",
                    background: "white",
                    cursor: "pointer",
                  }}
                >
                  {showTopics ? "Hide topics" : "Show topics"}
                </button>
                {showTopics && (
                  <div>
                    <ul style={{ marginTop: 0, paddingLeft: 18 }}>
                      {problem.topics.map((t: string, i: number) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

          {Array.isArray(problem.hints) && problem.hints.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <button
                onClick={() => setShowHints((v) => !v)}
                style={{
                  marginBottom: 6,
                  padding: "6px 10px",
                  borderRadius: 10,
                  border: "1px solid #d1d5db",
                  background: "white",
                  cursor: "pointer",
                }}
              >
                {showHints ? "Hide hints" : "Show hints"}
              </button>
              {showHints && (
                <ol style={{ marginTop: 0, paddingLeft: 18 }}>
                  {problem.hints.map((h: string, i: number) => (
                    <li
                      key={i}
                      style={{ marginBottom: 8, lineHeight: 1.55 }}
                    >
                      <span
                        style={{ whiteSpace: "pre-wrap" }}
                        dangerouslySetInnerHTML={{
                          __html: sanitizeHtml(h ?? ""),
                        }}
                      />
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default App;