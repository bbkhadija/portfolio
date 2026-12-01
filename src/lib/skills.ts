import { SKILL_CATEGORIES, isToolCategory, type Skill } from "./types";

export function getPortfolioSkillGroups(skills: Skill[]) {
  const grouped = new Map<string, Skill[]>();

  for (const skill of skills) {
    if (isToolCategory(skill.category)) continue;
    grouped.set(skill.category, [...(grouped.get(skill.category) ?? []), skill]);
  }

  const categoryOrder = new Map<string, number>(
    SKILL_CATEGORIES.map((category, index) => [category, index]),
  );
  return [...grouped.entries()]
    .sort(
      ([a], [b]) =>
        (categoryOrder.get(a) ?? Infinity) - (categoryOrder.get(b) ?? Infinity) ||
        a.localeCompare(b, "fr"),
    )
    .map(([category, items]) => ({
      category,
      skills: items
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "fr"))
        .map(({ id, name, description }) => ({ id, name, description })),
    }));
}
