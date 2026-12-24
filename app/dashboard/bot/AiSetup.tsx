"use client";

import { useEffect, useState } from "react";
import { BotConfig, PROVIDERS, Provider } from "@/lib/botConfig";
import { Icon } from "../Icon";
import { Select } from "../../components/Select";
import { api, explainError, json } from "./api";

type KeyInfo = { provider: Provider; last4: string };

// Who answers: the app's AI (credits) or the agent's own Gemini / ChatGPT / Claude key, and which model.
export function AiSetup({
  config,
  patch,
  initialKeys,
  platformReady,
  credits,
}: {
  config: BotConfig;
  patch: (p: Partial<BotConfig>) => void;
  initialKeys: KeyInfo[];
  platformReady: boolean;
  credits: number;
}) {
  const [keys, setKeys] = useState(initialKeys);
  const [models, setModels] = useState<string[] | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const own = config.aiKey === "own";
  const provider = own ? PROVIDERS.find((p) => p.id === config.aiProvider) : undefined;
  const saved = provider ? keys.find((k) => k.provider === provider.id) : undefined;

  // Models come from the provider itself, so closed ones never show up and new ones appear by themselves.
  const loadFor = saved ? provider?.id : undefined;
  useEffect(() => {
    setModels(null);
    setErr("");
    if (!loadFor) return;
    let stale = false;
    api<{ models: string[] }>(`/api/bot/keys?provider=${loadFor}`)
      .then((r) => !stale && setModels(r.models))
      .catch((e) => !stale && setErr(explainError((e as Error).message).text));
    return () => {
      stale = true;
    };
  }, [loadFor]);

  function choose(id: Provider | "") {
    setDraft("");
    setEditing(false);
    setErr("");
    if (!id) patch({ aiKey: "platform", aiProvider: "", aiModel: "" });
    else if (!own || config.aiProvider !== id) patch({ aiKey: "own", aiProvider: id, aiModel: "" });
  }

  async function saveKey() {
    if (!provider) return;
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ keys: KeyInfo[]; models: string[] }>("/api/bot/keys", json("POST", { provider: provider.id, key: draft }));
      setKeys(r.keys);
      setModels(r.models);
      setDraft("");
      setEditing(false);
    } catch (e) {
      setErr(explainError((e as Error).message).text);
    } finally {
      setBusy(false);
    }
  }

  async function removeKey() {
    if (!provider || !confirm(`${provider.name}-ийн түлхүүрийг устгах уу? Үүнийг ашигладаг чатбот AI-аар хариулахаа болино.`)) return;
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ keys: KeyInfo[] }>("/api/bot/keys", json("DELETE", { provider: provider.id }));
      setKeys(r.keys);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ai-setup">
      <span className="bot-label" id="ai-choice">Аль AI хариулах вэ?</span>
      <div className="ai-choices" role="radiogroup" aria-labelledby="ai-choice">
        <button type="button" role="radio" aria-checked={!own} className={own ? "choice" : "choice on"} onClick={() => choose("")}>
          <strong>Агент Про AI</strong>
          <span>{platformReady ? `Түлхүүр хэрэггүй · ${credits} кредит/хариулт` : "Одоогоор боломжгүй"}</span>
        </button>
        {PROVIDERS.map((p) => {
          const on = provider?.id === p.id;
          const has = keys.some((k) => k.provider === p.id);
          return (
            <button key={p.id} type="button" role="radio" aria-checked={on} className={on ? "choice on" : "choice"} onClick={() => choose(p.id)}>
              <strong>{p.name}</strong>
              <span>{has ? "Түлхүүр холбогдсон" : "Өөрийн түлхүүрээр"}</span>
            </button>
          );
        })}
      </div>
      <p className="muted small">Хадгалсны дараа зарын тайлбар бичүүлэх, үнийн харьцуулалтыг тайлбарлуулахад ч энэ AI ажиллана.</p>

      {provider && (!saved || editing) && (
        <div className="ai-key">
          <label className="field">
            <span>{provider.name}-ийн API түлхүүр</span>
            <div className="key-row">
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={provider.keyHint}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="button" className="primary" onClick={saveKey} disabled={busy || !draft.trim()}>
                {busy ? "Шалгаж байна…" : "Холбох"}
              </button>
            </div>
          </label>
          <p className="muted small">
            <a href={provider.keyUrl} target="_blank" rel="noreferrer">
              {provider.by}-оос түлхүүр авах
            </a>
            . Төлбөрийг {provider.by}-д шууд төлнө, Агент Про кредит хасагдахгүй. Түлхүүр шифрлэгдэж хадгалагдана.
            {editing && (
              <>
                {" "}
                <button type="button" className="link" onClick={() => setEditing(false)}>
                  Болих
                </button>
              </>
            )}
          </p>
        </div>
      )}

      {provider && saved && !editing && (
        <div className="ai-key">
          <div className="key-saved">
            <Icon name="check" />
            <span>
              Түлхүүр холбогдсон <span className="muted">(•••• {saved.last4})</span>
            </span>
            <div className="spacer" />
            <button type="button" className="link" onClick={() => setEditing(true)} disabled={busy}>
              Солих
            </button>
            <button type="button" className="link danger-text" onClick={removeKey} disabled={busy}>
              Устгах
            </button>
          </div>
          <label className="field">
            <span>Загвар</span>
            <Select
              value={config.aiModel}
              onChange={(aiModel) => patch({ aiModel })}
              disabled={!models}
              options={[
                { value: "", label: models ? "Автомат (хямд, хурдан)" : "Ачаалж байна…" },
                ...(config.aiModel && !models?.includes(config.aiModel) ? [config.aiModel] : []).concat(models ?? []).map((m) => ({ value: m, label: m })),
              ]}
            />
          </label>
          <p className="muted small">Ердийн асуултад «Автомат» хангалттай. Том загвар үнэтэй, удаан.</p>
        </div>
      )}
      {err && <p className="err small">{err}</p>}
    </div>
  );
}
