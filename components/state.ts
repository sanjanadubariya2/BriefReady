import type {
  AnalyzeResponse,
  BriefSection,
  BriefSectionKey,
  ChecklistEntry,
  Priority,
  ProjectType,
  Question,
} from "@/lib/types";
import type { BriefEdits } from "@/lib/persist";

export type Phase = "input" | "loading" | "result";

export type State = {
  phase: Phase;
  text: string;
  projectType: ProjectType | "auto";
  error: string | null;
  result: AnalyzeResponse | null;
  title: string;
  brief: BriefSection[];
  checklist: ChecklistEntry[];
  questions: Question[];
  dirty: boolean;
  activeItem: string | null;
};

export const initialState: State = {
  phase: "input",
  text: "",
  projectType: "auto",
  error: null,
  result: null,
  title: "",
  brief: [],
  checklist: [],
  questions: [],
  dirty: false,
  activeItem: null,
};

export type Action =
  | { type: "setText"; text: string }
  | { type: "setProjectType"; projectType: ProjectType | "auto" }
  | { type: "submit" }
  | { type: "success"; result: AnalyzeResponse }
  | { type: "failure"; error: string }
  | { type: "editTitle"; title: string }
  | { type: "editSection"; key: BriefSectionKey; content: string }
  | { type: "toggleCheck"; id: string }
  | { type: "editCheck"; id: string; text: string }
  | { type: "addCheck" }
  | { type: "removeCheck"; id: string }
  | { type: "editQuestion"; id: string; text: string }
  | { type: "setPriority"; id: string; priority: Priority }
  | { type: "addQuestion" }
  | { type: "removeQuestion"; id: string }
  | { type: "setActive"; id: string | null }
  | { type: "editRequest" }
  | { type: "startOver" }
  // Saved briefs: open one with its edits, and clear `dirty` once these exact edits are stored.
  | { type: "load"; result: AnalyzeResponse; edits: BriefEdits }
  | { type: "markClean"; edits: BriefEdits };

/** The editable part of the state, as saved to an account. */
export function editsOf(state: Pick<State, "title" | "brief" | "checklist" | "questions">): BriefEdits {
  return { title: state.title, brief: state.brief, checklist: state.checklist, questions: state.questions };
}

/** Same edits by reference (the reducer replaces arrays on every change, so this is exact and cheap). */
export function sameEdits(a: BriefEdits | null | undefined, b: BriefEdits | null | undefined): boolean {
  return (
    !!a && !!b && a.title === b.title && a.brief === b.brief && a.checklist === b.checklist && a.questions === b.questions
  );
}

let counter = 0;
const newId = (prefix: string) => `${prefix}-new-${Date.now().toString(36)}-${++counter}`;

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "setText":
      return { ...state, text: action.text, error: null };
    case "setProjectType":
      return { ...state, projectType: action.projectType };
    case "submit":
      return { ...state, phase: "loading", error: null };
    case "success":
      return {
        ...state,
        phase: "result",
        result: action.result,
        title: action.result.projectTitle,
        brief: action.result.brief,
        checklist: action.result.checklist,
        questions: action.result.questions,
        dirty: false,
        activeItem: null,
      };
    case "failure":
      return { ...state, phase: "input", error: action.error };
    case "editTitle":
      return { ...state, title: action.title, dirty: true };
    case "editSection":
      return {
        ...state,
        dirty: true,
        brief: state.brief.map((s) => (s.key === action.key ? { ...s, content: action.content } : s)),
      };
    case "toggleCheck":
      return {
        ...state,
        dirty: true,
        checklist: state.checklist.map((c) => (c.id === action.id ? { ...c, done: !c.done } : c)),
      };
    case "editCheck":
      return {
        ...state,
        dirty: true,
        checklist: state.checklist.map((c) => (c.id === action.id ? { ...c, text: action.text } : c)),
      };
    case "addCheck":
      return {
        ...state,
        dirty: true,
        checklist: [...state.checklist, { id: newId("c"), text: "", itemId: null, done: false }],
      };
    case "removeCheck":
      return { ...state, dirty: true, checklist: state.checklist.filter((c) => c.id !== action.id) };
    case "editQuestion":
      return {
        ...state,
        dirty: true,
        questions: state.questions.map((q) => (q.id === action.id ? { ...q, text: action.text } : q)),
      };
    case "setPriority":
      return {
        ...state,
        dirty: true,
        questions: state.questions.map((q) => (q.id === action.id ? { ...q, priority: action.priority } : q)),
      };
    case "addQuestion":
      return {
        ...state,
        dirty: true,
        questions: [...state.questions, { id: newId("q"), itemId: null, priority: 2, text: "" }],
      };
    case "removeQuestion":
      return { ...state, dirty: true, questions: state.questions.filter((q) => q.id !== action.id) };
    case "setActive":
      return { ...state, activeItem: action.id };
    case "editRequest":
      return { ...state, phase: "input", result: null, dirty: false, activeItem: null };
    case "startOver":
      return { ...initialState };
    case "load":
      return {
        ...state,
        phase: "result",
        text: action.result.originalText,
        projectType: action.result.projectType,
        error: null,
        result: action.result,
        title: action.edits.title,
        brief: action.edits.brief,
        checklist: action.edits.checklist,
        questions: action.edits.questions,
        dirty: false,
        activeItem: null,
      };
    case "markClean":
      return sameEdits(editsOf(state), action.edits) && state.dirty ? { ...state, dirty: false } : state;
  }
}
