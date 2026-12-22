"use client";

import { useId } from "react";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useI18n } from "@/hooks/use-i18n";
import { LOCALE_NAMES, LOCALES, type LocalePref } from "@/i18n";
import type { Prefs, ThemePref } from "@/lib/prefs";
import { CONDITIONS, type WeatherPref } from "@/map/weather";
import type { WeatherReport } from "@/lib/weather-api";
import { useWorld } from "@/components/site-provider";

interface RowProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children?: React.ReactNode;
}

function Row({ label, hint, checked, onChange, children }: RowProps) {
  const id = useId();
  return (
    <div className="px-3.5 py-2">
      <div className="flex min-h-7 items-center gap-2">
        <label htmlFor={id} className="flex-1 cursor-pointer text-sm font-medium">
          {label}
        </label>
        {hint && (
          <kbd aria-hidden className="kbd-key max-sm:hidden">
            {hint}
          </kbd>
        )}
        <Switch id={id} checked={checked} onCheckedChange={onChange} />
      </div>
      {children}
    </div>
  );
}

const THEMES: ThemePref[] = ["cycle", "light", "dark", "system"];
const LANGUAGES: LocalePref[] = ["auto", ...LOCALES];

const PILL =
  "h-7 rounded-full! px-3 text-xs font-semibold text-paper-dim hover:bg-transparent hover:text-paper data-[state=on]:bg-taxi data-[state=on]:text-taxi-ink";

interface SettingsPanelProps {
  report: WeatherReport | null | undefined;
  prefs: Prefs;
  onChange: (patch: Partial<Prefs>) => void;
  /** the world has outlines to draw (hoods.json is not empty) */
  hoodLines: boolean;
}

export function SettingsPanel({ prefs, onChange, hoodLines, report }: SettingsPanelProps) {
  const strengthId = useId();
  const { t, copy, locale } = useI18n();
  const world = useWorld();
  const keys: [string[], string][] = [
    [["/"], t.settings.keys.search],
    [["+", "−"], t.settings.keys.zoom],
    [["0"], t.settings.keys.wholeMap],
    [["←", "↑", "↓", "→"], t.settings.keys.move],
  ];
  return (
    <div className="pb-1.5">
      <div aria-hidden className="h-[3px] bg-taxi" />
      <h2 className="px-3.5 pt-3 pb-1 text-[10.5px] font-semibold tracking-[0.14em] text-paper-dim uppercase">
        {t.settings.title}
      </h2>

      <Row
        label={t.settings.minimap}
        hint="M"
        checked={prefs.minimap}
        onChange={(minimap) => onChange({ minimap })}
      />
      {hoodLines && (
        <Row
          label={copy.hoodLines.label}
          hint="B"
          checked={prefs.hoods}
          onChange={(hoods) => onChange({ hoods })}
        />
      )}
      <Row
        label={t.settings.tilt}
        hint="D"
        checked={prefs.tilt}
        onChange={(tilt) => onChange({ tilt })}
      >
        {prefs.tilt && (
          <div className="flex items-center gap-3 pt-2 pb-1">
            <label htmlFor={strengthId} className="text-xs text-paper-dim">
              {t.settings.strength}
            </label>
            <Slider
              id={strengthId}
              thumbLabel={t.settings.tiltStrengthLabel}
              min={0}
              max={100}
              step={5}
              value={[prefs.tiltStrength]}
              onValueChange={([tiltStrength]) => onChange({ tiltStrength })}
              className="flex-1"
            />
          </div>
        )}
      </Row>
      <Row label={t.settings.life} checked={prefs.life} onChange={(life) => onChange({ life })} />

      <div className="px-3.5 pt-2 pb-2.5">
        <span id={`${strengthId}-theme`} className="block pb-1.5 text-sm font-medium">
          {t.settings.timeOfDay}
        </span>
        <ToggleGroup
          type="single"
          size="sm"
          spacing={0}
          aria-labelledby={`${strengthId}-theme`}
          value={prefs.theme}
          onValueChange={(theme) => {
            // a single-choice group reports "" when the chosen one is pressed again: keep it
            if (theme) onChange({ theme: theme as ThemePref });
          }}
          className="w-full rounded-full bg-sign-raised p-0.5"
        >
          {THEMES.map((theme) => (
            <ToggleGroupItem key={theme} value={theme} className={`${PILL} flex-1 px-1.5`}>
              {t.settings.themes[theme]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className="px-3.5 py-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`${strengthId}-weather`} className="text-sm font-medium">
            {t.settings.weather}
          </label>
          <select
            id={`${strengthId}-weather`}
            value={prefs.weather}
            onChange={(event) => onChange({ weather: event.target.value as WeatherPref })}
            className="h-8 max-w-[66%] rounded-md bg-sign-raised px-2 text-sm text-paper focus-visible:outline-taxi"
          >
            {!world.fictional && <option value="live">{t.settings.conditions.live}</option>}
            {CONDITIONS.map((condition) => (
              <option key={condition} value={condition}>
                {t.settings.conditions[condition]}
              </option>
            ))}
          </select>
        </div>
        {prefs.weather === "live" && (
          <p role="status" className="pt-1 text-xs text-paper-dim">
            {report ? (
              <>
                {t.settings.conditions[report.condition]} ·{" "}
                <a
                  className="underline underline-offset-2"
                  href={`https://aviationweather.gov/data/metar/?id=${report.station}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {report.station}
                </a>{" "}
                ·{" "}
                <time dateTime={report.observedAt}>
                  {new Date(report.observedAt).toLocaleTimeString(locale, {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZoneName: "short",
                  })}
                </time>
              </>
            ) : report === null ? (
              t.settings.weatherUnavailable
            ) : (
              t.settings.weatherLoading
            )}
          </p>
        )}
      </div>

      <div className="px-3.5 pt-1 pb-2.5">
        <span id={`${strengthId}-lang`} className="block pb-1.5 text-sm font-medium">
          {t.settings.language}
        </span>
        <ToggleGroup
          type="single"
          size="sm"
          spacing={0}
          aria-labelledby={`${strengthId}-lang`}
          value={prefs.lang}
          onValueChange={(lang) => {
            if (lang) onChange({ lang: lang as LocalePref });
          }}
          className="w-full justify-between rounded-full bg-sign-raised p-0.5"
        >
          {LANGUAGES.map((lang) => (
            <ToggleGroupItem
              key={lang}
              value={lang}
              // each language under its own name, said in that language
              lang={lang === "auto" ? undefined : lang}
              className={`${PILL} flex-1 px-2`}
            >
              {lang === "auto" ? t.settings.languageAuto : LOCALE_NAMES[lang]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <ul className="flex flex-wrap gap-x-3.5 gap-y-1.5 border-t border-sign-line px-3.5 pt-3 pb-1.5 text-xs text-paper-dim max-sm:hidden">
        {keys.map(([caps, does]) => (
          <li key={does} className="flex items-center gap-1">
            {caps.map((k) => (
              <kbd key={k} className="kbd-key">
                {k}
              </kbd>
            ))}
            <span className="pl-0.5">{does}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
