import type { BakedObject } from '../game/objects/baked-file.ts';
import type { ObjectId } from '../game/objects/catalogue.ts';
import type { Param, ParamValue } from '../world-objects/kit/contract.ts';
import { EXHIBITS, GROUPS, type Exhibit } from './exhibits.ts';
import type { Settings } from './read-settings.ts';
import type { Walk } from './walk.ts';

const find = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
function make<K extends keyof HTMLElementTagNameMap>(tag: K, more: Partial<HTMLElementTagNameMap[K]> = {}, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] {
  const made = Object.assign(document.createElement(tag), more);
  made.append(...inside);
  return made;
}

/** The list of all objects, at the left. */
export class ObjectList {
  private readonly buttons = new Map<ObjectId, HTMLButtonElement>();

  constructor(choose: (exhibit: Exhibit) => void) {
    const list = find('nav');
    for (const group of GROUPS) {
      list.append(make('h2', { textContent: group }));
      for (const exhibit of EXHIBITS.filter((one) => one.group === group)) {
        const button = make('button', { type: 'button', textContent: exhibit.name });
        button.addEventListener('click', () => { choose(exhibit); });
        this.buttons.set(exhibit.id, button);
        list.append(button);
      }
    }
  }
  mark(id: ObjectId): void {
    for (const [one, button] of this.buttons) {
      if (one === id) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    this.buttons.get(id)!.scrollIntoView({ block: 'nearest' });
  }
}

/** The name of the object, how large it is, and what it can do. */
export class About {
  private readonly name = find('#about h2');
  private readonly numbers = find('#about p');
  private readonly moves = find('#moves');
  private readonly busy = find('#busy');

  tell({ name }: Exhibit, { max, levels }: BakedObject['head'], walk: Walk | null): void {
    this.name.textContent = name;
    const high = max[1];
    this.numbers.textContent = `${high < 1 ? `${Math.round(high * 100)} cm` : `${high.toFixed(1)} m`} high, ${Math.round(levels[0].triangles).toLocaleString('en')} triangles`;
    this.moves.replaceChildren(...(walk && walk.names.length > 1 ? walk.names : []).map((move) => {
      const button = make('button', { type: 'button', textContent: move });
      button.setAttribute('aria-pressed', String(move === walk!.now));
      button.addEventListener('click', () => {
        walk!.play(move);
        for (const one of this.moves.children) one.setAttribute('aria-pressed', String(one === button));
      });
      return button;
    }));
  }
  /** What is made now, or nothing. */
  working(text: string): void {
    if (text) this.busy.textContent = text;
    this.busy.toggleAttribute('data-on', text !== '');
  }
}

/** What somebody made of an object. */
export interface Version { preset: string; seed: number; values: Record<string, ParamValue> }

const placesOf = (step: number): number => Math.min(Math.max(Math.ceil(-Math.log10(step) - 1e-9), 0), 4);
/** Milliseconds without a new value, after which a slider that is still held shows its form. */
const WAIT = 180;

/** All settings of an object, at the right. The generator names them, so each object has its own. */
export class SettingsPanel {
  private readonly root = find('aside');
  private readonly change: (version: Version | null) => void;
  private version!: Version;
  private timer = 0;

  /** `change` hears each new version, and null when the object of the game is wanted again. */
  constructor(change: (version: Version | null) => void) { this.change = change; }

  clear(): void {
    clearTimeout(this.timer);
    this.root.replaceChildren();
  }

  show({ order: { preset, seed = 1, settings: own } }: Exhibit, settings: Settings): void {
    clearTimeout(this.timer);
    const original = (): Version => ({ preset, seed, values: { ...settings.presets[preset], ...own } });
    this.version = original();
    const [first, ...rest] = settings.groups;
    const fields = make('div');
    const fill = (): void => {
      const open = new Set([...fields.querySelectorAll<HTMLDetailsElement>('details[open]')].map(({ dataset }) => dataset.name));
      if (fields.children.length === 0 && first) open.add(first[0]);
      fields.replaceChildren(...[first, ...rest].filter(Boolean).map(([name, keys]) => {
        const section = make('details', { open: open.has(name) }, make('summary', { textContent: name }), ...keys.flatMap((key) => this.field(key, settings.params[key])));
        section.dataset.name = name;
        return section;
      }));
    };
    const presets = make('select', {}, ...Object.keys(settings.presets).map((name) => new Option(name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/^./, (letter) => letter.toUpperCase()), name)));
    presets.value = preset;
    presets.addEventListener('change', () => {
      this.version = { ...this.version, preset: presets.value, values: { ...settings.presets[presets.value] } };
      fill();
      this.change(this.version);
    });
    const another = make('button', { type: 'button', textContent: 'Another one' });
    another.addEventListener('click', () => {
      this.version.seed = 1 + Math.floor(Math.random() * 9999);
      this.change(this.version);
    });
    const reset = make('button', { type: 'button', textContent: 'Reset' });
    reset.addEventListener('click', () => {
      clearTimeout(this.timer);
      this.version = original();
      presets.value = preset;
      fill();
      this.change(null);
    });
    fill();
    this.root.replaceChildren(make('label', { className: 'wide' }, 'Kind', presets), make('div', { className: 'row' }, another, reset), fields);
    this.root.scrollTop = 0;
  }

  private set(key: string, value: ParamValue, wait = 0): void {
    this.version.values[key] = value;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => { this.change(this.version); }, wait);
  }

  private field(key: string, param: Param): HTMLElement[] {
    const value = this.version.values[key];
    switch (param.kind) {
      case 'number': {
        const input = make('input', { type: 'range', min: String(param.min), max: String(param.max), step: String(param.step), value: String(value) });
        const places = placesOf(param.step);
        const shown = make('output', { textContent: Number(value).toFixed(places) });
        input.addEventListener('input', () => { shown.textContent = input.valueAsNumber.toFixed(places); this.set(key, input.valueAsNumber, WAIT); });
        return [make('label', {}, param.label, shown, input)];
      }
      case 'color': {
        const input = make('input', { type: 'color', value: String(value) });
        input.addEventListener('input', () => { this.set(key, input.value, WAIT); });
        return [make('label', {}, param.label, input)];
      }
      case 'toggle': {
        const input = make('input', { type: 'checkbox', checked: Boolean(value) });
        input.addEventListener('change', () => { this.set(key, input.checked); });
        return [make('label', {}, param.label, input)];
      }
      case 'choice': {
        const input = make('select', {}, ...param.options.map((option) => new Option(option, option)));
        input.value = String(value);
        input.addEventListener('change', () => { this.set(key, input.value); });
        return [make('label', { className: 'wide' }, param.label, input)];
      }
      // A list is written by a program.
      case 'list': return [];
    }
  }
}
