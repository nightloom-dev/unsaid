// The view library: one React component per view of packages/screen. Values are printed with codec `show`.
import { Calendar } from "./calendar.tsx";
import { CellGrid } from "./cell-grid.tsx";
import { Console } from "./console.tsx";
import { DateInput, JsonInput, ListInput, NumberInput, Select, TextInput, Toggle } from "./controls.tsx";
import { FunctionScreen } from "./function-screen.tsx";
import { GroupCard } from "./group-card.tsx";
import { StringDiff } from "./string-diff.tsx";
import { BeforeAfterTable } from "./table.tsx";
import { Tree } from "./tree.tsx";
import { TwoLists } from "./two-lists.tsx";
import { ValueDiff } from "./value-diff.tsx";
import { Note } from "./value.tsx";
import "./views.css";
import "./group-card.css";
import "./table-calendar.css";
import "./lists.css";
import "./console.css";

export {
  BeforeAfterTable,
  Calendar,
  CellGrid,
  Console,
  DateInput,
  FunctionScreen,
  GroupCard,
  JsonInput,
  ListInput,
  Note,
  NumberInput,
  Select,
  StringDiff,
  TextInput,
  Toggle,
  Tree,
  TwoLists,
  ValueDiff,
};
export { cannotRunText, pathOf, signature } from "./function-screen.tsx";
export { kindText, verdictOf } from "./group-card.tsx";
export type { Verdict } from "./group-card.tsx";
export { itemsOf } from "./two-lists.tsx";
export { callText, formatCount, OutcomeView, SideLabel } from "./value.tsx";

export { library, ScreenContext } from "./library.tsx";
export type { ScreenData } from "./library.tsx";
