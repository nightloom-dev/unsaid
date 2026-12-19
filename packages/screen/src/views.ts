// The view library: names, descriptions and props of every component a screen program may use. No React here:
// web/src/views gives each spec its renderer with react-lang's defineComponent({ ...views.X, component }); the server
// uses `library`, whose components render nothing. A slot holding other views uses their `ref`, as OpenUI expects.
import { action, createLibrary, defineComponent, tagSchemaId } from '@openuidev/lang-core';
import { reactive } from '@openuidev/lang-core/runtime';
import { z } from 'zod';

/** The component every program's `root` statement calls. */
export const ROOT = 'FunctionScreen';

/** Shown in signatures as `GroupQuery`: the result of `Query("group", {id: "<group id>"}, {})`. At run time the tool result, `{}` until it arrives. */
const groupQuery = z.unknown();
tagSchemaId(groupQuery, 'GroupQuery');
/** Shown in signatures as `ProbeQuery`: the result of `Query("probe", {fn, args}, {})`. */
const probeQuery = z.unknown();
tagSchemaId(probeQuery, 'ProbeQuery');

const groupView = (name: string, description: string) =>
  defineComponent({ name, description, props: z.object({ group: groupQuery }), component: null });

const control = (name: string, description: string) =>
  defineComponent({
    name,
    description: `${description} Writes an encoded value into its $variable.`,
    props: z.object({ param: z.string(), value: reactive(z.unknown()) }),
    component: null,
  });

const BeforeAfterTable = groupView(
  'BeforeAfterTable',
  'Rows of input, main output and PR output. For numbers, short strings and small values.',
);
const Calendar = groupView('Calendar', 'A month with the day each side returned. For functions that return or read dates.');
const TwoLists = groupView('TwoLists', 'The two output lists next to each other, moved items linked. For reordered collections.');
const StringDiff = groupView('StringDiff', 'The two output strings with the changed characters marked. For text results.');
const CellGrid = groupView('CellGrid', 'Each output list as a row of cells. For split, parsed or tokenised text.');
const Tree = groupView('Tree', 'Both outputs as trees with the changed branch open. For nested objects.');
const ValueDiff = groupView('ValueDiff', 'Both outputs in full, the first difference marked. For anything else.');

const TextInput = control('TextInput', 'A text field for a string parameter.');
const NumberInput = control('NumberInput', 'A number field for a number parameter.');
const DateInput = control('DateInput', 'A date field for a Date parameter.');
const Toggle = control('Toggle', 'A switch for a boolean parameter.');
const Select = control('Select', 'A choice among the values of an enum or literal-union parameter.');
const ListInput = control('ListInput', 'A list editor for an array parameter.');
const JsonInput = control('JsonInput', 'A JSON editor for any other parameter.');

const Note = defineComponent({
  name: 'Note',
  description: 'One short sentence of plain text. No digits.',
  props: z.object({ text: z.string() }),
  component: null,
});

const GroupCard = defineComponent({
  name: 'GroupCard',
  description:
    'One behaviour group. Label, counts and the minimal example come from the group query; title is your one-line summary of the change; view shows the two outputs; intend runs Mutation("mark_intended"), flag runs Mutation("flag").',
  props: z.object({
    group: groupQuery,
    title: z.string(),
    view: z.union([
      BeforeAfterTable.ref,
      Calendar.ref,
      TwoLists.ref,
      StringDiff.ref,
      CellGrid.ref,
      Tree.ref,
      ValueDiff.ref,
    ]),
    intend: action().optional(),
    flag: action().optional(),
  }),
  component: null,
});

const Console = defineComponent({
  name: 'Console',
  description:
    'Live console. One control per parameter, in parameter order; result is the probe query whose args are the same $variables in the same order. Both versions run again on every change.',
  props: z.object({
    fn: z.string(),
    controls: z.array(
      z.union([TextInput.ref, NumberInput.ref, DateInput.ref, Toggle.ref, Select.ref, ListInput.ref, JsonInput.ref]),
    ),
    result: probeQuery,
  }),
  component: null,
});

const FunctionScreen = defineComponent({
  name: ROOT,
  description: 'The screen of one function: its group cards first, then notes, then one console.',
  props: z.object({ fn: z.string(), children: z.array(z.union([GroupCard.ref, Note.ref, Console.ref])) }),
  component: null,
});

/** The views that show one group: the `view` slot of `GroupCard`. */
export const groupViews = { BeforeAfterTable, Calendar, TwoLists, StringDiff, CellGrid, Tree, ValueDiff };
/** The controls of `Console`: arguments `(param, $variable)`. */
export const controls = { TextInput, NumberInput, DateInput, Toggle, Select, ListInput, JsonInput };

/**
 * Every view spec by name: `{ name, description, props, ref }` with `component: null`. A program's arguments are the
 * props in key order. The web defines each again with its React component.
 */
export const views = { FunctionScreen, GroupCard, ...groupViews, Console, ...controls, Note };
export type ViewName = keyof typeof views;
export type ViewProps<N extends ViewName> = z.infer<(typeof views)[N]['props']>;

/** The library without renderers, for the prompt and the parser. */
export const library = createLibrary({ components: Object.values(views), root: ROOT });
