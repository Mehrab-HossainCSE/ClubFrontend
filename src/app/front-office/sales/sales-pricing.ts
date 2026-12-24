// On-screen prices and totals of the sales screen, the same rules the API uses (FrontOfficeRules, OrderRowBuilder).
// They are for display only: on submit the server prices every line again from the database.
import { MenuItem, MenuResponse } from '../shared/front-office.models';
import { CartLine } from './sales.models';

export const OPEN_ITEM_ID = '9999';

export type GridRowKind = 'item' | 'option' | 'addon';

/** One row of the order grid: an item, one of its options, or one of its addons. */
export interface GridRow {
  /** lineKey for the item row, lineKey|o|OptionsId or lineKey|a|AddonsId for the others. */
  rowKey: string;
  lineKey: string;
  kind: GridRowKind;
  name: string;
  rpu: number;
  qty: number;
  amount: number;
  vat: number;
  sd: number;
  categoryId: string | null;
  isHappyHour: boolean;
  priority: string;
  hasInstruction: boolean;
}

export interface ScreenTotals {
  subTotal: number;
  serviceCharge: number;
  vat: number;
  sd: number;
  netAmount: number;
  memberTotal: number;
}

/** decimal.Round(x, digits): half to even. */
export function roundHalfEven(value: number, digits = 0): number {
  const factor = Math.pow(10, digits);
  const scaled = value * factor;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  const epsilon = 1e-9;
  let rounded: number;
  if (diff > 0.5 + epsilon) {
    rounded = floor + 1;
  } else if (diff < 0.5 - epsilon) {
    rounded = floor;
  } else {
    rounded = floor % 2 === 0 ? floor : floor + 1;
  }
  return rounded / factor;
}

/** Math.Round(x, digits, MidpointRounding.AwayFromZero). */
export function roundAwayFromZero(value: number, digits = 0): number {
  const factor = Math.pow(10, digits);
  return (Math.sign(value) * Math.round(Math.abs(value) * factor + 1e-9)) / factor;
}

function secondsOfDay(time: string): number {
  const [h, m, s] = time.split(':').map((part) => Number(part) || 0);
  return h * 3600 + m * 60 + s;
}

/** R2/R3: inside the happy-hour window, by time of day, both ends included. */
export function isHappyHour(now: Date, menu: MenuResponse): boolean {
  const seconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  return seconds >= secondsOfDay(menu.HappyHourStart) && seconds <= secondsOfDay(menu.HappyHourEnd);
}

/** R2: the item line's price. An options-priced item is free; its options carry the price. */
export function itemPrice(item: MenuItem, happyHour: boolean): number {
  if (item.OptionsPriced) {
    return 0;
  }
  return item.HappyHourApplicable && happyHour ? item.HappyHourPrice : item.RegularPrice;
}

/** Lines in the order the desktop grid shows them: by item ID, then in the order they were added. */
export function sortLines(lines: CartLine[]): CartLine[] {
  return lines
    .map((line, index) => ({ line, index }))
    .sort((a, b) => {
      const byId = a.line.itemId.toLowerCase().localeCompare(b.line.itemId.toLowerCase());
      return byId !== 0 ? byId : a.index - b.index;
    })
    .map((entry) => entry.line);
}

/** The grid rows of the cart, priced as the desktop prices them (R2, R3, D5). */
export function buildGridRows(lines: CartLine[], menu: MenuResponse, now: Date): GridRow[] {
  const happyHour = isHappyHour(now, menu);
  const items = new Map(menu.Items.map((i) => [i.ItemId.toLowerCase(), i]));
  const options = new Map(menu.Options.map((o) => [o.OptionsId.toLowerCase(), o]));
  const addons = new Map(menu.Addons.map((a) => [a.AddonsId.toLowerCase(), a]));
  const rows: GridRow[] = [];

  for (const line of sortLines(lines)) {
    const item = line.openItem ? undefined : items.get(line.itemId.toLowerCase());
    const itemHappyHour = !!item && item.HappyHourApplicable && happyHour;
    const rpu = line.openItem ? line.openItem.price : item ? itemPrice(item, happyHour) : 0;
    const categoryId = item ? item.CategoryId.trim() : null;

    rows.push({
      rowKey: line.key,
      lineKey: line.key,
      kind: 'item',
      name: line.name,
      rpu,
      qty: line.qty,
      amount: rpu * line.qty,
      vat: line.openItem ? 0 : (item?.VatPercent ?? 0),
      sd: line.openItem ? 0 : (item?.SdPercent ?? 0),
      categoryId,
      isHappyHour: itemHappyHour,
      priority: line.priority,
      hasInstruction: line.instructionIds.length > 0 || !!line.instructionText.trim(),
    });

    const optionRows: GridRow[] = line.options.map((chosen) => {
      const option = options.get(chosen.optionsId.toLowerCase());
      const price = option ? (itemHappyHour ? option.HappyHourPrice : option.RegularPrice) : 0;
      return {
        rowKey: `${line.key}|o|${chosen.optionsId}`,
        lineKey: line.key,
        kind: 'option',
        name: ` - ${chosen.name}`,
        rpu: price,
        qty: chosen.qty,
        amount: price * chosen.qty,
        // D5: options changed with Edit carry no VAT or SD
        vat: line.optionsEdited ? 0 : (option?.Vat ?? 0),
        sd: line.optionsEdited ? 0 : (option?.Sd ?? 0),
        categoryId,
        isHappyHour: itemHappyHour,
        priority: '',
        hasInstruction: false,
      };
    });

    const addonRows: GridRow[] = line.addons.map((chosen) => {
      const addon = addons.get(chosen.addonsId.toLowerCase());
      const price = addon?.Price ?? 0;
      return {
        rowKey: `${line.key}|a|${chosen.addonsId}`,
        lineKey: line.key,
        kind: 'addon',
        name: ` + ${chosen.name}`,
        rpu: price,
        qty: chosen.qty,
        amount: price * chosen.qty,
        vat: addon?.Vat ?? 0,
        sd: addon?.Sd ?? 0,
        categoryId,
        isHappyHour: false,
        priority: '',
        hasInstruction: false,
      };
    });

    // D5: edited options are saved again after the addons
    rows.push(...(line.optionsEdited ? [...addonRows, ...optionRows] : [...optionRows, ...addonRows]));
  }
  return rows;
}

/**
 * SalesNewMenuUI.GridDataBind totals, as the desktop shows them (D6): service charge rounds to whole units,
 * and complimentary option lines overwrite VAT and SD instead of adding to them.
 */
export function screenTotals(rows: GridRow[], serviceChargePercent: number, complimentaryCategoryId: string): ScreenTotals {
  let subTotal = 0;
  let temp = 0;
  let serviceCharge = 0;
  let vat = 0;
  let sd = 0;
  let memberTotal = 0;

  for (const row of rows) {
    const amount = row.qty * row.rpu;
    if (row.categoryId !== complimentaryCategoryId) {
      subTotal += amount;
      temp = amount;
      vat += (amount * row.vat) / 100;
      sd += (amount * row.sd) / 100;
      memberTotal += amount;
    } else if (row.kind === 'option') {
      subTotal += amount;
      temp = amount;
      vat = (amount * row.vat) / 100;
      sd = (amount * row.sd) / 100;
    }
    serviceCharge += roundHalfEven((temp * serviceChargePercent) / 100, 2);
  }
  serviceCharge = roundAwayFromZero(serviceCharge);
  return { subTotal, serviceCharge, vat, sd, netAmount: subTotal + serviceCharge + vat + sd, memberTotal };
}

/** R12, as the desktop checks it (D4): the global service charge % is added to the net amount again. */
export function isDailyLimitOver(creditLimit: number, todaysSale: number, netAmount: number, globalServiceChargePercent: number): boolean {
  const limit = roundAwayFromZero(creditLimit);
  if (limit <= 0) {
    return false;
  }
  const memberTotal = netAmount + roundHalfEven((netAmount * globalServiceChargePercent) / 100);
  return todaysSale + memberTotal > limit;
}

/** Initials for an item or category without a picture. */
export function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) {
    return '?';
  }
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}

/** One of five colour tones (0–4) for a name, always the same for the same name. Display only. */
export function nameTone(name: string): number {
  let hash = 0;
  for (const ch of name.trim().toLowerCase()) {
    hash = (hash * 31 + ch.charCodeAt(0)) % 1_000_003;
  }
  return hash % 5;
}

/** The four solid colours a menu category button can take (see sales-menu.component.scss). */
export type CategoryColour = 'purple' | 'yellow' | 'blue' | 'maroon';

const CATEGORY_COLOUR_ORDER: readonly CategoryColour[] = ['purple', 'yellow', 'blue', 'maroon'];

/**
 * Fixed colour for the menu categories below, keyed by lower-cased name. Display only.
 * A category not listed here gets a colour from its name. Edit this table to change a category's colour.
 */
const CATEGORY_COLOURS: Readonly<Record<string, CategoryColour>> = {
  'bakery': 'purple',
  'brewnique': 'yellow',
  'buffet menu': 'blue',
  'bumper tambola': 'maroon',
  'carb & veg': 'purple',
  'chinese': 'blue',
  'club night bbq menu': 'maroon',
  'continental food': 'purple',
  'drinks': 'yellow',
  'fest': 'blue',
  'fish & meat': 'maroon',
};

/** The solid colour of a menu category: its fixed colour when listed, otherwise one picked from its name. */
export function categoryColour(name: string): CategoryColour {
  return CATEGORY_COLOURS[name.trim().toLowerCase()] ?? CATEGORY_COLOUR_ORDER[nameTone(name) % CATEGORY_COLOUR_ORDER.length];
}
