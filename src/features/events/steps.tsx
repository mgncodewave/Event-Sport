"use client";

import { Plus, Trash2, Wand2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, RadioGroup } from "@/components/ui/choice";
import { FormField, Input, NativeSelect, Textarea } from "@/components/ui/form-field";
import { sec_events } from "@/messages/sections/events";
import { defaultCategories, defaultDocuments, hasRulesPlaceholders, rulesTemplate } from "./defaults";
import { emptyCategory, emptySession } from "./payloads";
import { slugify } from "./slug";
import { categorySexes, documentTypes, refundRules, type DocumentRequirement } from "./status";
import type { CategoriesValues, CategoryValues, InfoValues, RulesValues, SessionValues } from "./types";

const messages = { events: sec_events } as const;

const t = messages.events;
type Errors = Record<string, string>;

interface StepProps<T> {
  values: T;
  onChange: (next: T) => void;
  errors: Errors;
  /** Published event: the public link and the age rules cannot change any more. */
  locked: boolean;
}

function Row({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-field border border-line p-4">
      <legend className="px-1 font-bold">{label}</legend>
      {children}
    </fieldset>
  );
}

// ---- Step 1 ------------------------------------------------------------------------------------------------------

export function StepInfo({ values, onChange, errors, locked }: StepProps<InfoValues>) {
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const set = (patch: Partial<InfoValues>) => onChange({ ...values, ...patch });
  const setSession = (index: number, patch: Partial<SessionValues>) =>
    set({ sessions: values.sessions.map((s, i) => (i === index ? { ...s, ...patch } : s)) });

  // The public link follows the name until the organiser edits it by hand (and never moves after publication).
  const changeName = (name: string) =>
    set(!locked && values.slug === slugify(values.name) ? { name, slug: slugify(name) } : { name });

  const addSession = () => {
    const row = emptySession();
    setLastAdded(row.key);
    set({ sessions: [...values.sessions, row] });
  };

  return (
    <div className="flex flex-col gap-6">
      <FormField label={t.info.name} error={errors.name} required>
        {(p) => (
          <Input
            {...p}
            value={values.name}
            onChange={(e) => changeName(e.target.value)}
            autoComplete="off"
            maxLength={120}
          />
        )}
      </FormField>
      <FormField
        label={t.info.slug}
        hint={locked ? messages.events.wizard.lockedNotice : t.info.slugHint}
        error={errors.slug}
        required
      >
        {(p) => (
          <div className="flex items-center gap-2">
            <span aria-hidden className="text-muted">
              {t.info.slugPrefix}
            </span>
            <Input
              {...p}
              value={values.slug}
              onChange={(e) => set({ slug: e.target.value.toLowerCase() })}
              disabled={locked}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={80}
            />
          </div>
        )}
      </FormField>
      <FormField label={t.info.sport} error={errors.sport} required>
        {(p) => <Input {...p} value={values.sport} onChange={(e) => set({ sport: e.target.value })} maxLength={60} />}
      </FormField>
      <FormField label={t.info.description} hint={t.info.descriptionHint} error={errors.description}>
        {(p) => (
          <Textarea
            {...p}
            value={values.description}
            onChange={(e) => set({ description: e.target.value })}
            maxLength={5000}
            rows={5}
          />
        )}
      </FormField>
      <FormField label={t.info.venue} hint={t.info.venueHint} error={errors.venue}>
        {(p) => <Input {...p} value={values.venue} onChange={(e) => set({ venue: e.target.value })} maxLength={200} />}
      </FormField>
      <FormField label={t.info.venueMapUrl} hint={t.info.venueMapUrlHint} error={errors.venueMapUrl}>
        {(p) => (
          <Input
            {...p}
            type="url"
            inputMode="url"
            value={values.venueMapUrl}
            onChange={(e) => set({ venueMapUrl: e.target.value })}
          />
        )}
      </FormField>

      <section aria-labelledby="sessions-title" className="flex flex-col gap-4">
        <div>
          <h2 id="sessions-title" className="h-sub">
            {t.info.sessionsTitle}
          </h2>
          <p className="text-sm text-muted">{t.info.sessionsHint}</p>
          <p className="text-sm text-muted">{t.info.timeZoneHint}</p>
        </div>
        {errors.sessions && (
          <p role="alert" className="text-sm font-medium text-danger">
            {errors.sessions}
          </p>
        )}
        {values.sessions.map((session, index) => (
          <Row key={session.key} label={t.info.sessionLegend(index + 1)}>
            <FormField label={t.info.sessionName} error={errors[`sessions.${index}.name`]} required>
              {(p) => (
                <Input
                  {...p}
                  value={session.name}
                  onChange={(e) => setSession(index, { name: e.target.value })}
                  maxLength={80}
                  autoFocus={lastAdded === session.key}
                />
              )}
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label={t.info.sessionStart} error={errors[`sessions.${index}.startsAt`]} required>
                {(p) => (
                  <Input
                    {...p}
                    type="datetime-local"
                    value={session.startsAt}
                    onChange={(e) => setSession(index, { startsAt: e.target.value })}
                  />
                )}
              </FormField>
              <FormField label={t.info.sessionEnd} error={errors[`sessions.${index}.endsAt`]} required>
                {(p) => (
                  <Input
                    {...p}
                    type="datetime-local"
                    value={session.endsAt}
                    onChange={(e) => setSession(index, { endsAt: e.target.value })}
                  />
                )}
              </FormField>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              aria-label={t.info.removeSession(session.name)}
              onClick={() => set({ sessions: values.sessions.filter((_, i) => i !== index) })}
            >
              <Trash2 aria-hidden className="size-4" />
              {t.common.remove}
            </Button>
          </Row>
        ))}
        <Button variant="secondary" className="self-start" onClick={addSession}>
          <Plus aria-hidden className="size-4" />
          {t.info.addSession}
        </Button>
      </section>

      <section aria-labelledby="window-title" className="flex flex-col gap-4">
        <h2 id="window-title" className="h-sub">
          {t.info.registrationTitle}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t.info.opensAt} hint={t.info.opensAtHint} error={errors.registrationOpensAt}>
            {(p) => (
              <Input
                {...p}
                type="datetime-local"
                value={values.registrationOpensAt}
                onChange={(e) => set({ registrationOpensAt: e.target.value })}
              />
            )}
          </FormField>
          <FormField label={t.info.closesAt} hint={t.info.closesAtHint} error={errors.registrationClosesAt}>
            {(p) => (
              <Input
                {...p}
                type="datetime-local"
                value={values.registrationClosesAt}
                onChange={(e) => set({ registrationClosesAt: e.target.value })}
              />
            )}
          </FormField>
          <FormField label={t.info.cashHold} hint={t.info.cashHoldHint} error={errors.cashHoldHours} required>
            {(p) => (
              <Input
                {...p}
                type="text"
                inputMode="numeric"
                value={values.cashHoldHours}
                onChange={(e) => set({ cashHoldHours: e.target.value })}
              />
            )}
          </FormField>
        </div>
      </section>
    </div>
  );
}

// ---- Step 2 ------------------------------------------------------------------------------------------------------

const sexOptions = categorySexes.map((value) => ({ value, label: t.categories.sexes[value] }));
const refundOptions = refundRules.map((value) => ({ value, label: t.categories.refundRules[value] }));

export function StepCategories({ values, onChange, errors, locked }: StepProps<CategoriesValues>) {
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const set = (patch: Partial<CategoriesValues>) => onChange({ ...values, ...patch });
  const setCategory = (index: number, patch: Partial<CategoryValues>) =>
    set({ categories: values.categories.map((c, i) => (i === index ? { ...c, ...patch } : c)) });

  const addCategory = () => {
    const row = emptyCategory();
    setLastAdded(row.key);
    set({ categories: [...values.categories, row] });
  };
  const useDefaults = () =>
    set({
      categories: defaultCategories.map((d) =>
        emptyCategory({ label: d.label, ageMin: String(d.ageMin), ageMax: d.ageMax === null ? "" : String(d.ageMax) }),
      ),
    });

  const referenceOptions = (["first_match", "jan_1"] as const).map((value) => ({
    value,
    label: t.categories.referenceModes[value].label,
    description: t.categories.referenceModes[value].description,
  }));
  const calculationOptions = (["completed_years", "birth_year"] as const).map((value) => ({
    value,
    label: t.categories.calculations[value].label,
    description: t.categories.calculations[value].description,
  }));

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="age-title" className="flex flex-col gap-4">
        <h2 id="age-title" className="h-sub">
          {t.categories.ageTitle}
        </h2>
        <RadioGroup
          legend={t.categories.referenceMode}
          options={referenceOptions}
          value={values.ageReferenceMode}
          onValueChange={(v) => set({ ageReferenceMode: v as CategoriesValues["ageReferenceMode"] })}
          disabled={locked}
        />
        <RadioGroup
          legend={t.categories.calculation}
          options={calculationOptions}
          value={values.ageCalculation}
          onValueChange={(v) => set({ ageCalculation: v as CategoriesValues["ageCalculation"] })}
          disabled={locked}
        />
      </section>

      <section aria-labelledby="categories-title" className="flex flex-col gap-4">
        <div>
          <h2 id="categories-title" className="h-sub">
            {t.categories.title}
          </h2>
          <p className="text-sm text-muted">{t.categories.lead}</p>
        </div>
        {errors.categories && (
          <p role="alert" className="text-sm font-medium text-danger">
            {errors.categories}
          </p>
        )}
        {values.categories.length === 0 && (
          <Button variant="secondary" className="self-start" onClick={useDefaults}>
            <Wand2 aria-hidden className="size-4" />
            {t.categories.useDefaults}
          </Button>
        )}
        {values.categories.map((category, index) => {
          const e = (field: string) => errors[`categories.${index}.${field}`];
          return (
            <Row key={category.key} label={t.categories.cardTitle(index + 1)}>
              <FormField label={t.categories.label} error={e("label")} required>
                {(p) => (
                  <Input
                    {...p}
                    value={category.label}
                    onChange={(ev) => setCategory(index, { label: ev.target.value })}
                    maxLength={60}
                    autoFocus={lastAdded === category.key}
                  />
                )}
              </FormField>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label={t.categories.ageMin} error={e("ageMin")} required>
                  {(p) => (
                    <Input
                      {...p}
                      inputMode="numeric"
                      value={category.ageMin}
                      onChange={(ev) => setCategory(index, { ageMin: ev.target.value })}
                    />
                  )}
                </FormField>
                <FormField label={t.categories.ageMax} hint={t.categories.ageMaxHint} error={e("ageMax")}>
                  {(p) => (
                    <Input
                      {...p}
                      inputMode="numeric"
                      value={category.ageMax}
                      onChange={(ev) => setCategory(index, { ageMax: ev.target.value })}
                    />
                  )}
                </FormField>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label={t.categories.sex} error={e("sex")} required>
                  {(p) => (
                    <NativeSelect
                      {...p}
                      options={sexOptions}
                      value={category.sex}
                      onChange={(ev) => setCategory(index, { sex: ev.target.value as CategoryValues["sex"] })}
                    />
                  )}
                </FormField>
                <FormField label={t.categories.level} hint={t.categories.levelHint} error={e("level")}>
                  {(p) => (
                    <Input
                      {...p}
                      value={category.level}
                      onChange={(ev) => setCategory(index, { level: ev.target.value })}
                      maxLength={40}
                    />
                  )}
                </FormField>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label={t.categories.quota} hint={t.categories.quotaHint} error={e("quota")} required>
                  {(p) => (
                    <Input
                      {...p}
                      inputMode="numeric"
                      value={category.quota}
                      onChange={(ev) => setCategory(index, { quota: ev.target.value })}
                    />
                  )}
                </FormField>
                <FormField label={t.categories.price} hint={t.categories.priceHint} error={e("price")} required>
                  {(p) => (
                    <Input
                      {...p}
                      inputMode="numeric"
                      value={category.price}
                      onChange={(ev) => setCategory(index, { price: ev.target.value })}
                    />
                  )}
                </FormField>
              </div>
              <FormField label={t.categories.deadline} hint={t.categories.deadlineHint} error={e("deadline")}>
                {(p) => (
                  <Input
                    {...p}
                    type="datetime-local"
                    value={category.deadline}
                    onChange={(ev) => setCategory(index, { deadline: ev.target.value })}
                  />
                )}
              </FormField>
              <Button
                variant="secondary"
                size="sm"
                className="self-start"
                aria-label={t.categories.remove(category.label)}
                onClick={() => set({ categories: values.categories.filter((_, i) => i !== index) })}
              >
                <Trash2 aria-hidden className="size-4" />
                {t.common.remove}
              </Button>
            </Row>
          );
        })}
        {values.categories.length > 0 && (
          <Button variant="secondary" className="self-start" onClick={addCategory}>
            <Plus aria-hidden className="size-4" />
            {t.categories.add}
          </Button>
        )}
        {values.categories.length === 0 && (
          <Button variant="ghost" className="self-start" onClick={addCategory}>
            <Plus aria-hidden className="size-4" />
            {t.categories.add}
          </Button>
        )}
      </section>

      <section aria-labelledby="refund-title" className="flex flex-col gap-4">
        <div>
          <h2 id="refund-title" className="h-sub">
            {t.categories.refundTitle}
          </h2>
          <p className="text-sm text-muted">{t.categories.refundLead}</p>
        </div>
        <FormField
          label={t.categories.refundCutoffDays}
          hint={t.categories.refundCutoffHint}
          error={errors.refundCutoffDays}
          required
        >
          {(p) => (
            <Input
              {...p}
              inputMode="numeric"
              value={values.refundCutoffDays}
              onChange={(ev) => set({ refundCutoffDays: ev.target.value })}
            />
          )}
        </FormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t.categories.refundBefore} error={errors.refundBeforeCutoff} required>
            {(p) => (
              <NativeSelect
                {...p}
                options={refundOptions}
                value={values.refundBeforeCutoff}
                onChange={(ev) =>
                  set({ refundBeforeCutoff: ev.target.value as CategoriesValues["refundBeforeCutoff"] })
                }
              />
            )}
          </FormField>
          <FormField label={t.categories.refundAfter} error={errors.refundAfterCutoff} required>
            {(p) => (
              <NativeSelect
                {...p}
                options={refundOptions}
                value={values.refundAfterCutoff}
                onChange={(ev) => set({ refundAfterCutoff: ev.target.value as CategoriesValues["refundAfterCutoff"] })}
              />
            )}
          </FormField>
        </div>
        <Checkbox
          label={t.categories.refundMedical}
          description={t.categories.refundMedicalHint}
          checked={values.refundMedicalException}
          onCheckedChange={(checked) => set({ refundMedicalException: checked === true })}
        />
      </section>
    </div>
  );
}

// ---- Step 3 ------------------------------------------------------------------------------------------------------

const requirementOptions = (["none", "all", "minors"] as const).map((value) => ({
  value,
  label: t.documents.requirement[value],
}));

export function StepDocuments({
  categories,
  rules,
  onCategories,
  onRules,
  errors,
  rulesVersion,
}: {
  categories: CategoriesValues;
  rules: RulesValues;
  onCategories: (next: CategoriesValues) => void;
  onRules: (next: RulesValues) => void;
  errors: { categories: Errors; rules: Errors };
  rulesVersion: number | null;
}) {
  const setRequirement = (index: number, type: (typeof documentTypes)[number], value: DocumentRequirement) =>
    onCategories({
      ...categories,
      categories: categories.categories.map((c, i) =>
        i === index ? { ...c, documents: { ...c.documents, [type]: value } } : c,
      ),
    });

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="documents-title" className="flex flex-col gap-4">
        <div>
          <h2 id="documents-title" className="h-sub">
            {t.documents.title}
          </h2>
          <p className="text-sm text-muted">{t.documents.lead}</p>
        </div>
        {categories.categories.length === 0 && <p className="text-muted">{t.documents.noCategory}</p>}
        {categories.categories.map((category, index) => (
          <Row key={category.key} label={t.documents.for(category.label || t.categories.cardTitle(index + 1))}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {documentTypes.map((type) => (
                <FormField key={type} label={t.documents.types[type]} required>
                  {(p) => (
                    <NativeSelect
                      {...p}
                      options={requirementOptions}
                      value={category.documents[type] ?? defaultDocuments[type]}
                      onChange={(ev) => setRequirement(index, type, ev.target.value as DocumentRequirement)}
                    />
                  )}
                </FormField>
              ))}
            </div>
          </Row>
        ))}
        {Object.keys(errors.categories).length > 0 && (
          <p role="alert" className="text-sm font-medium text-danger">
            {t.wizard.saveState.invalid}
          </p>
        )}
      </section>

      <section aria-labelledby="rules-title" className="flex flex-col gap-4">
        <div>
          <h2 id="rules-title" className="h-sub">
            {t.rules.title}
          </h2>
          <p className="text-sm text-muted">{t.rules.lead}</p>
        </div>
        <FormField label={t.rules.body} hint={t.rules.bodyHint} error={errors.rules.body} required>
          {(p) => (
            <Textarea
              {...p}
              rows={16}
              className="min-h-72"
              value={rules.body}
              onChange={(ev) => onRules({ body: ev.target.value })}
              maxLength={30000}
            />
          )}
        </FormField>
        {hasRulesPlaceholders(rules.body) && (
          <p role="status" className="text-sm font-medium text-warning">
            {t.rules.placeholders}
          </p>
        )}
        {rules.body.trim() === "" && (
          <Button variant="secondary" className="self-start" onClick={() => onRules({ body: rulesTemplate })}>
            <Wand2 aria-hidden className="size-4" />
            {t.rules.useTemplate}
          </Button>
        )}
        {rulesVersion !== null && <p className="text-sm text-muted">{t.rules.versionSaved(rulesVersion)}</p>}
      </section>
    </div>
  );
}
