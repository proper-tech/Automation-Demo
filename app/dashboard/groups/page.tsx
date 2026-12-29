"use client";

import { useEffect, useState } from "react";
import type { Group } from "@/lib/sharing";
import { LIMITS } from "@/lib/limits";
import { Icon } from "../Icon";
import { Loading } from "../Loading";
import GroupForm from "./GroupForm";

// The Facebook groups this agent posts listings in. Saved once, used on every listing's share screen.
export default function GroupsPage() {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [editing, setEditing] = useState<string>("");
  const [name, setName] = useState("");

  useEffect(() => {
    fetch("/api/groups", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setGroups(d.groups ?? []))
      .catch(() => setGroups([]));
  }, []);

  async function rename(g: Group) {
    const res = await fetch(`/api/groups/${g.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) setGroups((x) => x!.map((y) => (y.id === g.id ? d.group : y)));
    setEditing("");
  }

  async function remove(g: Group) {
    if (!window.confirm(`«${g.name}» группийг жагсаалтаас хасах уу? Өмнө тавьсан бүртгэл хэвээр үлдэнэ.`)) return;
    await fetch(`/api/groups/${g.id}`, { method: "DELETE" });
    setGroups((x) => x!.filter((y) => y.id !== g.id));
  }

  return (
    <div className="page simple">
      <header className="page-head">
        <div>
          <h1>Facebook группууд</h1>
          <p className="muted">Зар тавьдаг Facebook группуудаа энд нэг удаа нэмнэ. Зар бүрийн «Группт тавих» хэсэгт эдгээр гарч ирнэ.</p>
        </div>
      </header>

      <section className="card">
        <h2>Шинэ групп</h2>
        <GroupForm onAdded={(g) => setGroups((x) => [...(x ?? []), g])} />
      </section>

      <section className="card">
        <h2>Хадгалсан группууд {groups && groups.length > 0 && <span className="muted small">({groups.length})</span>}</h2>
        {groups === null ? (
          <Loading rows={2} bare />
        ) : groups.length === 0 ? (
          <p className="muted">Одоогоор групп алга.</p>
        ) : (
          <ul className="group-rows">
            {groups.map((g) => (
              <li key={g.id} className="group-row">
                <div className="group-top">
                  {editing === g.id ? (
                    <form className="paste-row" onSubmit={(e) => { e.preventDefault(); rename(g); }}>
                      <input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.groupName} autoFocus aria-label="Группийн нэр" />
                      <button className="btn primary sm" disabled={!name.trim()}>Хадгалах</button>
                      <button type="button" className="btn ghost sm" onClick={() => setEditing("")}>Болих</button>
                    </form>
                  ) : (
                    <>
                      <div className="group-name">
                        <strong>{g.name}</strong>
                        <a className="small muted" href={g.url} target="_blank" rel="noreferrer">{g.url.replace("https://www.", "")}</a>
                      </div>
                      <div className="group-actions">
                        <button className="btn ghost sm" onClick={() => { setEditing(g.id); setName(g.name); }} aria-label="Нэр солих">
                          <Icon name="edit" size={14} />
                        </button>
                        <button className="btn ghost sm" onClick={() => remove(g)} aria-label="Хасах">
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
