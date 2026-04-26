import React, { startTransition, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type JobEvent = {
  at: string;
  type: string;
  message: string;
};

type SelectedTask = {
  id: string;
  title: string;
  priority?: string;
  risk?: string;
  status?: string;
  acceptance_criteria?: string[];
  files?: string[];
};

type Job = {
  id: string;
  trigger: string;
  repo: string;
  status: string;
  selectedTask: SelectedTask | null;
  activeAgent: string | null;
  modelUsed: string | null;
  estimatedCostUsd: number;
  lockedFiles: string[];
  changedFiles: string[];
  tests: string[];
  testResults: { passed?: boolean; results?: Array<{ command: string; passed: boolean; duration_ms?: number; stderr?: string }> } | null;
  review: { decision?: string; notes?: string } | null;
  debateResult: { decision?: string; defender?: string; challenger?: string; judge?: string } | null;
  fixIterations: number;
  prUrl: string | null;
  finalReport: string | null;
  events: JobEvent[];
  updatedAt: string;
};

const apiBase = import.meta.env.VITE_API_BASE || "http://localhost:4311";

function App() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<"syncing" | "live" | "offline">("syncing");
  const activeJob = jobs.find((job) => job.id === activeJobId) || jobs[0];

  useEffect(() => {
    refreshJobs();
    const source = new EventSource(`${apiBase}/events`);

    source.onopen = () => setConnectionState("live");
    source.onerror = () => setConnectionState("offline");
    source.onmessage = (message) => {
      const payload = JSON.parse(message.data);
      startTransition(() => {
        setJobs((current) => {
          const rest = current.filter((job) => job.id !== payload.job.id);
          return [payload.job, ...rest].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        });
        setActiveJobId(payload.job.id);
        setConnectionState("live");
      });
    };

    return () => source.close();
  }, []);

  async function refreshJobs() {
    try {
      const response = await fetch(`${apiBase}/jobs`);
      const data = await response.json();
      setJobs(data.jobs);
      setConnectionState("live");
    } catch {
      setConnectionState("offline");
    }
  }

  async function runManualJob() {
    const response = await fetch(`${apiBase}/jobs/run-task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo: "local", trigger: "manual_dashboard_action" })
    });
    const data = await response.json();
    setActiveJobId(data.job.id);
    await refreshJobs();
  }

  return (
    <main className="shell">
      <div className="ambientGrid" />
      <Header
        activeJob={activeJob}
        connectionState={connectionState}
        onRun={runManualJob}
        onRefresh={refreshJobs}
      />

      <section className="workspace">
        <JobSidebar jobs={jobs} activeJobId={activeJob?.id || null} onSelect={setActiveJobId} />
        <section className="commandDeck">
          {activeJob ? <JobDetails job={activeJob} /> : <EmptyState />}
        </section>
      </section>
    </main>
  );
}

function Header({
  activeJob,
  connectionState,
  onRun,
  onRefresh
}: {
  activeJob?: Job;
  connectionState: string;
  onRun: () => void;
  onRefresh: () => void;
}) {
  return (
    <header className="hero">
      <div className="heroCopy">
        <div className="signalRow">
          <span className={`signalDot ${connectionState}`} />
          <span>LangGraph Orchestrator</span>
          <span className="divider">/</span>
          <span>{connectionState}</span>
        </div>
        <h1>Autonomous code mission control</h1>
        <InlineTask job={activeJob} />
      </div>
      <div className="heroActions">
        <button className="ghostButton" onClick={onRefresh}>Refresh</button>
        <button className="runButton" onClick={onRun}>Run one task</button>
      </div>
    </header>
  );
}

function InlineTask({ job }: { job?: Job }) {
  if (!job?.selectedTask) {
    return (
      <div className="inlineTask empty">
        <span className="tag">TASK</span>
        <strong>No selected task yet</strong>
        <span>Waiting for the next safe backlog item.</span>
      </div>
    );
  }

  return (
    <div className="inlineTask">
      <span className="tag">{job.selectedTask.id}</span>
      <strong>{job.selectedTask.title}</strong>
      <span>{job.status} / {job.activeAgent || "no active agent"} / {job.modelUsed || "model pending"}</span>
    </div>
  );
}

function JobSidebar({
  jobs,
  activeJobId,
  onSelect
}: {
  jobs: Job[];
  activeJobId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <aside className="sideRail">
      <div className="railHeader">
        <span>Runs</span>
        <strong>{jobs.length}</strong>
      </div>
      {jobs.length === 0 ? <p className="muted">No jobs yet. The cockpit is quiet.</p> : null}
      <div className="jobStack">
        {jobs.map((job) => (
          <button
            className={`jobCard ${job.id === activeJobId ? "active" : ""}`}
            key={job.id}
            onClick={() => onSelect(job.id)}
          >
            <span className={`statusPill ${job.status}`}>{job.status}</span>
            <strong>{job.repo}</strong>
            <small>{job.trigger}</small>
            <small>{formatTime(job.updatedAt)}</small>
          </button>
        ))}
      </div>
    </aside>
  );
}

function JobDetails({ job }: { job: Job }) {
  const events = [...job.events].reverse();

  return (
    <div className="details">
      <StatusStrip job={job} />

      <section className="metricsGrid">
        <Metric label="Agent" value={job.activeAgent || "Idle"} tone="cyan" />
        <Metric label="Model" value={job.modelUsed || "Pending"} tone="green" />
        <Metric label="Cost" value={`$${job.estimatedCostUsd.toFixed(4)}`} tone="amber" />
        <Metric label="Review" value={job.review?.decision || "Pending"} tone="pink" />
        <Metric label="Fixes" value={String(job.fixIterations || 0)} tone="cyan" />
      </section>

      <CollapsiblePanel title="Task Packet" eyebrow="inline backlog context" defaultOpen>
        <TaskPacket job={job} />
      </CollapsiblePanel>

      <div className="panelGrid">
        <CollapsiblePanel title="File Locks" count={job.lockedFiles.length} defaultOpen>
          <TokenList items={job.lockedFiles} empty="No files locked." />
        </CollapsiblePanel>

        <CollapsiblePanel title="Diff Stream" count={job.changedFiles.length} defaultOpen>
          <TokenList items={job.changedFiles} empty="No changed files yet." />
        </CollapsiblePanel>
      </div>

      <div className="panelGrid">
        <CollapsiblePanel title="Tests" count={job.tests.length}>
          <TestsBlock job={job} />
        </CollapsiblePanel>

        <CollapsiblePanel title="Review + PR" count={job.prUrl ? 1 : 0}>
          <ReviewBlock job={job} />
        </CollapsiblePanel>
      </div>

      <CollapsiblePanel title="Lifecycle Events" count={job.events.length} defaultOpen>
        <section className="timeline">
          {events.map((event) => (
            <article key={`${event.at}-${event.type}-${event.message}`} className="event">
              <div>
                <span>{event.type}</span>
                <time>{formatTime(event.at)}</time>
              </div>
              <p>{event.message}</p>
            </article>
          ))}
        </section>
      </CollapsiblePanel>

      <CollapsiblePanel title="Final Report" count={job.finalReport ? 1 : 0}>
        {job.finalReport ? <pre className="finalReport">{job.finalReport}</pre> : <p className="muted">No final report emitted yet.</p>}
      </CollapsiblePanel>

      <CollapsiblePanel title="Pre-PR Debate" count={job.debateResult ? 1 : 0}>
        <DebateBlock job={job} />
      </CollapsiblePanel>
    </div>
  );
}

function StatusStrip({ job }: { job: Job }) {
  return (
    <section className={`statusStrip ${job.status}`}>
      <div>
        <span>Current status</span>
        <strong>{job.status}</strong>
      </div>
      <div>
        <span>Repository</span>
        <strong>{job.repo}</strong>
      </div>
      <div>
        <span>Trigger</span>
        <strong>{job.trigger}</strong>
      </div>
      <div>
        <span>Updated</span>
        <strong>{formatTime(job.updatedAt)}</strong>
      </div>
    </section>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <article className={`metric ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function TaskPacket({ job }: { job: Job }) {
  const task = job.selectedTask;
  if (!task) {
    return <p className="muted">No task selected yet.</p>;
  }

  return (
    <div className="taskPacket">
      <div className="taskHeadline">
        <span className="tag">{task.id}</span>
        <strong>{task.title}</strong>
      </div>
      <div className="chipRow">
        <span className="chip">priority: {task.priority || "unknown"}</span>
        <span className="chip">risk: {task.risk || "unknown"}</span>
        <span className="chip">status: {task.status || job.status}</span>
      </div>
      <TokenList items={task.acceptance_criteria || []} empty="No acceptance criteria emitted yet." />
    </div>
  );
}

function ReviewBlock({ job }: { job: Job }) {
  return (
    <div className="reviewBlock">
      <div className="reviewDecision">
        <span>Decision</span>
        <strong>{job.review?.decision || "Pending"}</strong>
      </div>
      {job.review?.notes ? <p>{job.review.notes}</p> : <p className="muted">No reviewer notes yet.</p>}
      {job.prUrl ? <a href={job.prUrl}>{job.prUrl}</a> : <code>PR not created</code>}
    </div>
  );
}

function TestsBlock({ job }: { job: Job }) {
  const results = job.testResults?.results || [];
  if (results.length === 0) {
    return <TokenList items={job.tests} empty="No test commands reported yet." />;
  }

  return (
    <div className="testResultList">
      {results.map((result) => (
        <article className={`testResult ${result.passed ? "passed" : "failed"}`} key={result.command}>
          <strong>{result.command}</strong>
          <span>{result.passed ? "passed" : "failed"} / {result.duration_ms || 0}ms</span>
          {result.stderr ? <code>{result.stderr}</code> : null}
        </article>
      ))}
    </div>
  );
}

function DebateBlock({ job }: { job: Job }) {
  const debate = job.debateResult;
  if (!debate) {
    return <p className="muted">No pre-PR debate result yet.</p>;
  }

  return (
    <div className="reviewBlock">
      <div className="reviewDecision">
        <span>Decision</span>
        <strong>{debate.decision || "Pending"}</strong>
      </div>
      <p><strong>Defender:</strong> {debate.defender || "No defender argument."}</p>
      <p><strong>Challenger:</strong> {debate.challenger || "No challenger argument."}</p>
      <p><strong>Judge:</strong> {debate.judge || "No judge summary."}</p>
    </div>
  );
}

function CollapsiblePanel({
  title,
  eyebrow,
  count,
  defaultOpen = false,
  children
}: {
  title: string;
  eyebrow?: string;
  count?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className={`collapsePanel ${open ? "open" : ""}`}>
      <button className="collapseHeader" onClick={() => setOpen((value) => !value)}>
        <span className="collapseGlyph">{open ? "-" : "+"}</span>
        <span>
          {eyebrow ? <small>{eyebrow}</small> : null}
          <strong>{title}</strong>
        </span>
        {typeof count === "number" ? <em>{count}</em> : null}
      </button>
      {open ? <div className="collapseBody">{children}</div> : null}
    </section>
  );
}

function TokenList({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) {
    return <p className="muted">{empty}</p>;
  }

  return (
    <div className="tokenList">
      {items.map((item) => <code key={item}>{item}</code>)}
    </div>
  );
}

function EmptyState() {
  return (
    <section className="emptyState">
      <span className="scanline" />
      <h2>No active run</h2>
      <p>Start a manual task or wait for a webhook. Nothing is looping in the void. Good little robot.</p>
    </section>
  );
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "unknown";
  }

  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

createRoot(document.getElementById("root")!).render(<App />);
