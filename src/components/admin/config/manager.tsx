"use client";

import type { AdminConfigData } from "./types";
import { CategoryCreateForm, CategoryRow } from "./categories";
import { BadgeCreateForm, BadgeRow } from "./badges";
import { QuestTemplateCreateForm, QuestTemplateRow } from "./templates";
import { FeatureFlagForm, FeatureFlagRow } from "./flags";
import { AnnouncementCreateForm, AnnouncementRow } from "./announcements";

export function AdminConfigManager({ initial }: { initial: AdminConfigData }) {
  return (
    <div className="admin-config-grid">
      <section className="admin-panel" aria-labelledby="admin-categories-title">
        <h2 id="admin-categories-title">Categories</h2>
        <CategoryCreateForm />
        <div className="admin-config-list">
          {initial.categories.length === 0 ? (
            <p className="muted">No platform categories configured.</p>
          ) : (
            initial.categories.map((category) => (
              <CategoryRow key={category.id} category={category} />
            ))
          )}
        </div>
      </section>

      <section className="admin-panel" aria-labelledby="admin-badges-title">
        <h2 id="admin-badges-title">Badge definitions</h2>
        <BadgeCreateForm />
        <div className="admin-config-list">
          {initial.badges.length === 0 ? (
            <p className="muted">No badge versions defined.</p>
          ) : (
            initial.badges.map((badge) => <BadgeRow key={badge.id} badge={badge} />)
          )}
        </div>
      </section>

      <section className="admin-panel" aria-labelledby="admin-templates-title">
        <h2 id="admin-templates-title">Quest templates</h2>
        <QuestTemplateCreateForm />
        <div className="admin-config-list">
          {initial.templates.length === 0 ? (
            <p className="muted">No quest templates configured.</p>
          ) : (
            initial.templates.map((template) => (
              <QuestTemplateRow key={template.id} template={template} />
            ))
          )}
        </div>
      </section>

      <section className="admin-panel" aria-labelledby="admin-flags-title">
        <h2 id="admin-flags-title">Feature flags</h2>
        <FeatureFlagForm />
        <div className="admin-config-list">
          {initial.flags.length === 0 ? (
            <p className="muted">No feature flags in the database.</p>
          ) : (
            initial.flags.map((flag) => <FeatureFlagRow key={flag.key} flag={flag} />)
          )}
        </div>
      </section>

      <section className="admin-panel admin-panel-wide" aria-labelledby="admin-announcements-title">
        <h2 id="admin-announcements-title">Global announcement banners</h2>
        <AnnouncementCreateForm />
        <div className="admin-config-list">
          {initial.announcements.length === 0 ? (
            <p className="muted">No announcements created.</p>
          ) : (
            initial.announcements.map((announcement) => (
              <AnnouncementRow key={announcement.id} announcement={announcement} />
            ))
          )}
        </div>
      </section>
    </div>
  );
}
