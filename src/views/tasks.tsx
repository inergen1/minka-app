"use client";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { cvar, today, useT } from "@/lib/use-t";
import { useMinka, useUI, withUndo } from "@/store/minka";
import { key } from "@/lib/dates";
import { isOverdue, taskStats } from "@/lib/tasks";
import type { Task } from "@/lib/types";
import { Bars, Metric, RingMeter, ShareBar } from "@/components/charts";
import { countBy, tasksDoneDays } from "@/lib/series";
import { taskArea } from "@/lib/goals";
import { num } from "@/lib/dates";

type View = "table" | "list" | "board";

/** Today's date as a local yyyy-mm-dd key (never toISOString: that is UTC and is yesterday before 3am in Riyadh). */
const todayKey = () => key(today());

// ── Table view ──────────────────────────────────────────────
function TableView({ tasks }: { tasks: Task[] }) {
  const { t, L } = useT();
  const { goals, areas, toggleTask, removeTask } = useMinka();
  const edit = useUI((s) => s.openQuickAdd);
  const d = todayKey();

  return (
    <div className="tasks-table-wrap">
      <table className="tasks-table">
        <thead>
          <tr>
            <th style={{ width: 36 }} />
            <th>{t.colTask}</th>
            <th>{t.colArea}</th>
            <th>{t.colGoal}</th>
            <th>{t.colDue}</th>
            <th style={{ width: 80 }}>{t.colStatus}</th>
            <th style={{ width: 64 }} />
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const goal = goals.find((g) => g.id === task.goal);
            const areaId = task.area ?? goal?.area;
            const area = areas.find((a) => a.id === areaId);
            const overdue = isOverdue(task, d);
            return (
              <tr key={task.id} className={task.done ? "row-done" : overdue ? "row-overdue" : ""} style={cvar(areaId ?? "")}>
                <td>
                  <button className={`task-check${task.done ? " checked" : ""}`} onClick={() => toggleTask(task.id)} aria-label={task.done ? t.markUndone : t.markDone}>
                    {task.done && <Icon name="check" />}
                  </button>
                </td>
                <td className="task-title-cell"><span>{L(task.title)}</span></td>
                <td>{area ? <span className="tag" style={cvar(areaId ?? "")}>{L(area.name)}</span> : "—"}</td>
                <td className="task-goal-cell">{goal ? <span className="small">{L(goal.title)}</span> : "—"}</td>
                <td className={`task-due-cell num small${overdue ? " overdue-text" : ""}`}>
                  {task.due ? task.due : "—"}
                </td>
                <td>
                  <span className={`status-chip ${task.done ? "done" : overdue ? "overdue" : "pending"}`}>
                    {task.done ? t.statusDone : overdue ? t.statusLate : t.statusPending}
                  </span>
                </td>
                <td className="row-actions">
                  <button className="icon-btn small" onClick={() => edit("task", task.id)} aria-label={t.edit}><Icon name="pencil" /></button>
                  <button className="icon-btn small danger" aria-label={t.delete} onClick={() => withUndo(t.deletedTask, t.undo, () => removeTask(task.id))}><Icon name="trash-2" /></button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── List view ────────────────────────────────────────────────
function ListView({ tasks }: { tasks: Task[] }) {
  const { t, L } = useT();
  const { goals, areas, toggleTask, removeTask } = useMinka();
  const edit = useUI((s) => s.openQuickAdd);
  const d = todayKey();

  // Group by area
  const grouped: Record<string, Task[]> = {};
  tasks.forEach((task) => {
    const areaId = task.area ?? goals.find((g) => g.id === task.goal)?.area ?? "—";
    if (!grouped[areaId]) grouped[areaId] = [];
    grouped[areaId].push(task);
  });

  return (
    <div className="tasks-list">
      {Object.entries(grouped).map(([areaId, list]) => {
        const area = areas.find((a) => a.id === areaId);
        return (
          <div key={areaId} className="task-group">
            <div className="task-group-hd" style={cvar(areaId)}>
              <span className="dot" />{area ? L(area.name) : "—"}
            </div>
            {list.map((task) => {
              const overdue = isOverdue(task, d);
              return (
                <div key={task.id} className={`task-list-row${task.done ? " done" : overdue ? " overdue" : ""}`} style={cvar(areaId)}>
                  <button className={`task-check${task.done ? " checked" : ""}`} onClick={() => toggleTask(task.id)} aria-label={task.done ? t.markUndone : t.markDone}>
                    {task.done && <Icon name="check" />}
                  </button>
                  <div className="task-list-body">
                    <span className="task-list-title">{L(task.title)}</span>
                    {task.due && <span className={`task-list-due small${overdue ? " overdue-text" : ""}`}>{task.due}</span>}
                  </div>
                  <div className="task-list-actions">
                    <button className="icon-btn small" onClick={() => edit("task", task.id)} aria-label={t.edit}><Icon name="pencil" /></button>
                    <button className="icon-btn small danger" aria-label={t.delete} onClick={() => withUndo(t.deletedTask, t.undo, () => removeTask(task.id))}><Icon name="trash-2" /></button>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

// ── Board / Kanban view ──────────────────────────────────────
function BoardView({ tasks }: { tasks: Task[] }) {
  const { t, L } = useT();
  const { goals, areas, toggleTask } = useMinka();
  const d = todayKey();

  const backlog = tasks.filter((t) => !t.done && (!t.due || t.due > d));
  const todayTasks = tasks.filter((t) => !t.done && t.due && t.due <= d);
  const done = tasks.filter((t) => t.done);

  const col = (title: string, items: Task[], cls: string) => (
    <div className={`board-col ${cls}`}>
      <div className="board-col-hd"><span>{title}</span><span className="board-count">{items.length}</span></div>
      <div className="board-cards">
        {items.map((task) => {
          const areaId = task.area ?? goals.find((g) => g.id === task.goal)?.area;
          const area = areas.find((a) => a.id === areaId);
          return (
            <div key={task.id} className="board-card" style={cvar(areaId ?? "")}>
              <div className="board-card-title">{L(task.title)}</div>
              <div className="board-card-foot">
                {area && <span className="tag" style={cvar(areaId ?? "")}>{L(area.name)}</span>}
                {task.due && <span className="board-card-due small">{task.due}</span>}
                <button className={`task-check small${task.done ? " checked" : ""}`} onClick={() => toggleTask(task.id)} aria-label={task.done ? t.markUndone : t.markDone}>
                  {task.done && <Icon name="check" />}
                </button>
              </div>
            </div>
          );
        })}
        {items.length === 0 && <div className="board-empty">{t.nothingHere}</div>}
      </div>
    </div>
  );

  return (
    <div className="board-wrap">
      {col(t.backlogCol, backlog, "col-backlog")}
      {col(t.todayCol, todayTasks, "col-today")}
      {col(t.doneCol, done, "col-done")}
    </div>
  );
}

// ── Main TasksView ───────────────────────────────────────────
export function TasksView() {
  const { t, L, lang } = useT();
  const { tasks, areas, goals } = useMinka();
  const openAdd = useUI((s) => s.openQuickAdd);
  const [view, setView] = useState<View>("table");
  const [filter, setFilter] = useState<"all" | "pending" | "done">("all");
  const [areaFilter, setAreaFilter] = useState<string>("all");
  const stats = taskStats(tasks, todayKey());
  const days14 = tasksDoneDays(tasks, today(), 14);
  const open = tasks.filter((x) => !x.done);
  const openByArea = countBy(open, (x) => taskArea(x, goals)).map((c) => ({ ...c, color: `var(--a-${c.id})`, label: L(areas.find((a) => a.id === c.id)?.name) || c.id }));

  const filtered = tasks.filter((task) => {
    if (filter === "pending") return !task.done;
    if (filter === "done") return task.done;
    return true;
  }).filter((task) => {
    if (areaFilter === "all") return true;
    const aId = task.area ?? goals.find((g) => g.id === task.goal)?.area;
    return aId === areaFilter;
  });

  return (
    <div className="page-tasks">
      <div className="page-hd">
        <div>
          <h1 className="page-title">{t.nav.tasks}</h1>
          <p className="page-sub">{t.tasksSub}</p>
        </div>
        <button className="btn primary" onClick={() => openAdd("task")}><Icon name="plus" />{t.add}</button>
      </div>

      {/* Stats cards */}
      <section className="metrics" style={{ "--n": 3 } as React.CSSProperties}>
        <Metric label={t.stCompleted} value={`${stats.pct}%`} tone="var(--turq)" foot={`${num(lang, stats.done)} / ${num(lang, stats.total)}`}
          chart={<RingMeter value={stats.pct / 100} size={58} label={`${stats.pct}%`} />} />
        <Metric label={t.doneDaily} value={num(lang, days14.reduce((a, x) => a + x.value, 0))} unit={t.last14} tone="var(--lapis)"
          chart={<Bars height={48} showLabels={false} label={t.doneDaily} data={days14.map((x, i) => ({ v: x.value, hi: i === days14.length - 1, title: `${x.key}: ${x.value}` }))} />} />
        <Metric label={`${t.stDueToday} · ${t.stOverdue}`} value={<>{num(lang, stats.dueToday)}<span className="metric-sep">/</span><span style={{ color: stats.overdue ? "var(--danger)" : undefined }}>{num(lang, stats.overdue)}</span></>}
          foot={open.length ? <ShareBar label={t.byArea} segments={openByArea} /> : null} />
      </section>

      {/* Controls */}
      <div className="view-bar">
        <div className="segmented">
          {(["table", "list", "board"] as View[]).map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
              <Icon name={v === "table" ? "table-2" : v === "list" ? "list" : "layout-dashboard"} />
              <span>{v === "table" ? t.tableView : v === "list" ? t.listView : t.kanban}</span>
            </button>
          ))}
        </div>
        <div className="tasks-filters">
          <select className="area-select" value={areaFilter} onChange={(e) => setAreaFilter(e.target.value)} aria-label={t.area}>
            <option value="all">{t.allAreas}</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{L(a.name)}</option>)}
          </select>
          {(["all", "pending", "done"] as const).map((f) => (
            <button key={f} className={`chip-btn${filter === f ? " active" : ""}`} onClick={() => setFilter(f)}>
              {f === "all" ? t.all : f === "pending" ? t.fPending : t.fDone}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state"><Icon name="inbox" /><p>{t.nothingHere}</p></div>
      ) : view === "table" ? (
        <TableView tasks={filtered} />
      ) : view === "list" ? (
        <ListView tasks={filtered} />
      ) : (
        <BoardView tasks={filtered} />
      )}
    </div>
  );
}
