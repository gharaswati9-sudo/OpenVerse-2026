"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { apiRequest, firstFieldError, type ApiFailure } from "@/lib/client-api";
import { ENGINE_GAME_TYPES } from "@/modules/games/engines";
import {
  GAME_DIFFICULTIES,
  GAME_DIFFICULTY_LABELS,
  GAME_TYPE_LABELS,
  type GameDifficulty,
  type GameSummary,
} from "@/modules/games/types";

const DEFAULT_CONFIGS: Record<string, string> = {
  "2048": JSON.stringify({ size: 4, target: 2048, spawnFourChance: 0.1 }, null, 2),
  tic_tac_toe: JSON.stringify(
    { boardSize: 3, opponent: "simple", winScore: 100, drawScore: 25 },
    null,
    2,
  ),
  sliding_puzzle: JSON.stringify({ size: 3, shuffleMoves: 40, scorePerMove: 10 }, null, 2),
  memory_match: JSON.stringify({ pairs: 6, scorePerTurn: 15, completionBonus: 200 }, null, 2),
};

interface AdminGamesClientProps {
  initialGames: GameSummary[];
}

export function AdminGamesClient({ initialGames }: AdminGamesClientProps) {
  const router = useRouter();
  const [games, setGames] = useState(initialGames);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [rules, setRules] = useState("");
  const [gameType, setGameType] = useState<string>("2048");
  const [difficulty, setDifficulty] = useState<GameDifficulty>("normal");
  const [configText, setConfigText] = useState(DEFAULT_CONFIGS["2048"] ?? "{}");
  const [sortOrder, setSortOrder] = useState("0");
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function resetForm() {
    setEditingId(null);
    setSlug("");
    setName("");
    setDescription("");
    setRules("");
    setGameType("2048");
    setDifficulty("normal");
    setConfigText(DEFAULT_CONFIGS["2048"] ?? "{}");
    setSortOrder("0");
    setActive(true);
    setFailure(null);
    setLocalError(null);
  }

  function beginEdit(game: GameSummary) {
    setEditingId(game.id);
    setSlug(game.slug);
    setName(game.name);
    setDescription(game.description);
    setRules(game.rules);
    setGameType(game.gameType);
    setDifficulty(game.difficulty);
    setConfigText(JSON.stringify(game.config, null, 2));
    setSortOrder(String(game.sortOrder));
    setActive(game.active);
    setFailure(null);
    setLocalError(null);
    setSuccess(null);
  }

  function changeGameType(nextType: string) {
    setGameType(nextType);
    if (!editingId) {
      setConfigText(DEFAULT_CONFIGS[nextType] ?? "{}");
    }
  }

  async function save() {
    setLocalError(null);
    setFailure(null);
    setSuccess(null);
    let parsedConfig: unknown;
    try {
      parsedConfig = JSON.parse(configText);
    } catch {
      setLocalError("Config must be valid JSON.");
      return;
    }
    if (typeof parsedConfig !== "object" || parsedConfig === null || Array.isArray(parsedConfig)) {
      setLocalError("Config must be a JSON object.");
      return;
    }
    const payload = {
      slug,
      name,
      description,
      rules,
      gameType,
      difficulty,
      config: parsedConfig,
      active,
      sortOrder: Number(sortOrder),
    };
    setBusy(true);
    const result = editingId
      ? await apiRequest<GameSummary>(`/api/v1/admin/games/${editingId}`, {
          method: "PATCH",
          body: payload,
        })
      : await apiRequest<GameSummary>("/api/v1/admin/games", {
          method: "POST",
          body: payload,
        });
    setBusy(false);
    if (!result.ok) {
      setFailure(result);
      return;
    }
    if (editingId) {
      const updated = result.data;
      setGames((current) => current.map((game) => (game.id === updated.id ? updated : game)));
      setSuccess(`Updated ${updated.name}.`);
    } else {
      const created = result.data;
      setGames((current) =>
        [...current, created].sort(
          (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
        ),
      );
      setSuccess(`Created ${created.name}.`);
    }
    setEditingId(result.data.id);
    setConfigText(JSON.stringify(result.data.config, null, 2));
    router.refresh();
  }

  async function toggleActive(game: GameSummary) {
    setTogglingId(game.id);
    setFailure(null);
    setSuccess(null);
    const result = await apiRequest<GameSummary>(`/api/v1/admin/games/${game.id}`, {
      method: "PATCH",
      body: { active: !game.active },
    });
    setTogglingId(null);
    if (!result.ok) {
      setFailure(result);
      return;
    }
    const updated = result.data;
    setGames((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    setSuccess(`${updated.name} is now ${updated.active ? "active" : "inactive"}.`);
    router.refresh();
  }

  function fieldError(field: string): string | undefined {
    return failure ? firstFieldError(failure, field) : undefined;
  }

  return (
    <div className="admin-games-layout">
      <Card className="admin-games-form-card">
        <div className="card-header">
          <h2 className="card-title">{editingId ? "Edit game" : "Add a game"}</h2>
          <p className="card-desc">
            Game configs are validated by the shared deterministic engines before saving.
          </p>
        </div>
        <form
          className="form-grid admin-games-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          {localError ? <p className="field-error">{localError}</p> : null}
          {failure ? (
            <p className="field-error" role="alert">
              {failure.message}
            </p>
          ) : null}
          {success ? (
            <p className="field-success" role="status">
              {success}
            </p>
          ) : null}

          <div className="form-row">
            <div className="field">
              <Label htmlFor="admin-game-name">Name</Label>
              <Input
                id="admin-game-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={busy}
                maxLength={80}
              />
              {fieldError("name") ? <p className="field-error">{fieldError("name")}</p> : null}
            </div>
            <div className="field">
              <Label htmlFor="admin-game-slug">Slug</Label>
              <Input
                id="admin-game-slug"
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                disabled={busy}
                maxLength={60}
                placeholder="quest-2048"
              />
              {fieldError("slug") ? <p className="field-error">{fieldError("slug")}</p> : null}
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <Label htmlFor="admin-game-type">Engine</Label>
              <Select
                id="admin-game-type"
                value={gameType}
                onChange={(event) => changeGameType(event.target.value)}
                disabled={busy}
              >
                {ENGINE_GAME_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {GAME_TYPE_LABELS[type]}
                  </option>
                ))}
              </Select>
              {fieldError("gameType") ? (
                <p className="field-error">{fieldError("gameType")}</p>
              ) : null}
            </div>
            <div className="field">
              <Label htmlFor="admin-game-difficulty">Difficulty</Label>
              <Select
                id="admin-game-difficulty"
                value={difficulty}
                onChange={(event) => setDifficulty(event.target.value as GameDifficulty)}
                disabled={busy}
              >
                {GAME_DIFFICULTIES.map((value) => (
                  <option key={value} value={value}>
                    {GAME_DIFFICULTY_LABELS[value]}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="field">
            <Label htmlFor="admin-game-description">Description</Label>
            <Textarea
              id="admin-game-description"
              value={description}
              rows={2}
              onChange={(event) => setDescription(event.target.value)}
              disabled={busy}
              maxLength={1000}
            />
            {fieldError("description") ? (
              <p className="field-error">{fieldError("description")}</p>
            ) : null}
          </div>

          <div className="field">
            <Label htmlFor="admin-game-rules">Rules shown to players</Label>
            <Textarea
              id="admin-game-rules"
              value={rules}
              rows={4}
              onChange={(event) => setRules(event.target.value)}
              disabled={busy}
              maxLength={5000}
            />
            {fieldError("rules") ? <p className="field-error">{fieldError("rules")}</p> : null}
          </div>

          <div className="field">
            <Label htmlFor="admin-game-config">Config (JSON)</Label>
            <Textarea
              id="admin-game-config"
              className="code-textarea"
              value={configText}
              rows={8}
              onChange={(event) => setConfigText(event.target.value)}
              disabled={busy}
              spellCheck={false}
            />
            {fieldError("config") ? (
              <ul className="field-error">
                {(failure?.fieldErrors?.config ?? []).map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="form-row">
            <div className="field">
              <Label htmlFor="admin-game-sort">Sort order</Label>
              <Input
                id="admin-game-sort"
                type="number"
                min={0}
                max={10000}
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
                disabled={busy}
              />
              {fieldError("sortOrder") ? (
                <p className="field-error">{fieldError("sortOrder")}</p>
              ) : null}
            </div>
            <div className="field">
              <Label htmlFor="admin-game-active">Status</Label>
              <label className="check-row" htmlFor="admin-game-active">
                <input
                  id="admin-game-active"
                  type="checkbox"
                  checked={active}
                  onChange={(event) => setActive(event.target.checked)}
                  disabled={busy}
                />
                <span>Active in the catalog</span>
              </label>
            </div>
          </div>

          <div className="row">
            <Button type="submit" variant="primary" disabled={busy || !name.trim() || !slug.trim()}>
              {busy ? "Saving…" : editingId ? "Save changes" : "Create game"}
            </Button>
            {editingId ? (
              <Button type="button" variant="ghost" onClick={resetForm} disabled={busy}>
                New game
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      <div className="admin-games-list">
        {games.length === 0 ? (
          <Card>
            <p className="muted">No games yet. Add the first game with the form.</p>
          </Card>
        ) : (
          games.map((game) => (
            <Card
              key={game.id}
              className={editingId === game.id ? "admin-game-card is-editing" : "admin-game-card"}
            >
              <div className="admin-game-card-head">
                <div>
                  <h3>{game.name}</h3>
                  <p className="muted">
                    /{game.slug} · {GAME_TYPE_LABELS[game.gameType]} · v{game.version}
                  </p>
                </div>
                <div className="zone-tags">
                  <Badge tone={game.active ? "success" : "danger"}>
                    {game.active ? "Active" : "Inactive"}
                  </Badge>
                  <Badge tone="lilac">{GAME_DIFFICULTY_LABELS[game.difficulty]}</Badge>
                </div>
              </div>
              <p className="admin-game-desc">{game.description}</p>
              <p className="field-hint">Sort order {game.sortOrder}</p>
              <div className="row">
                <Button type="button" variant="ghost" size="sm" onClick={() => beginEdit(game)}>
                  Edit
                </Button>
                <Button
                  type="button"
                  variant={game.active ? "danger" : "primary"}
                  size="sm"
                  onClick={() => void toggleActive(game)}
                  disabled={togglingId === game.id}
                >
                  {togglingId === game.id ? "Saving…" : game.active ? "Deactivate" : "Activate"}
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
