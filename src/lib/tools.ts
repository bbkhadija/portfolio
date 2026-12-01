import {
  Brush,
  Facebook,
  FileText,
  FolderOpen,
  Image,
  Instagram,
  Kanban,
  Layers,
  Linkedin,
  Music2,
  Palette,
  Shapes,
  Table2,
  ClipboardList,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { isToolCategory, type Skill } from "./types";

export type PortfolioTool = {
  name: string;
  icon: LucideIcon;
};

export const PORTFOLIO_TOOL_NAMES = [
  "Adobe Illustrator",
  "Adobe Photoshop",
  "Canva",
  "Figma",
  "Instagram",
  "Facebook",
  "LinkedIn",
  "TikTok",
  "Meta Business Suite",
  "Trello",
  "Google Sheets",
  "Google Docs",
  "Google Forms",
  "Google Drive",
] as const;

export const TOOL_CATALOG: PortfolioTool[] = [
  { name: "Adobe Illustrator", icon: Brush },
  { name: "Adobe Photoshop", icon: Image },
  { name: "Canva", icon: Palette },
  { name: "Figma", icon: Shapes },
  { name: "Instagram", icon: Instagram },
  { name: "Facebook", icon: Facebook },
  { name: "LinkedIn", icon: Linkedin },
  { name: "TikTok", icon: Music2 },
  { name: "Meta Business Suite", icon: Layers },
  { name: "Trello", icon: Kanban },
  { name: "Google Docs", icon: FileText },
  { name: "Google Sheets", icon: Table2 },
  { name: "Google Forms", icon: ClipboardList },
  { name: "Google Drive", icon: FolderOpen },
];

const TOOL_ICONS = new Map(TOOL_CATALOG.map(({ name, icon }) => [name, icon]));
TOOL_ICONS.set("Photoshop", Image);

export function getPortfolioTools(skills: Skill[]): PortfolioTool[] {
  return skills
    .filter((skill) => isToolCategory(skill.category))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "fr"))
    .map(({ name }) => ({ name, icon: TOOL_ICONS.get(name) ?? Wrench }));
}
