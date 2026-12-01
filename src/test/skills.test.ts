import { describe, expect, it } from "vitest";
import { fallbackPortfolioSkills, fallbackSkills } from "@/lib/fallback";
import { getPortfolioSkillGroups } from "@/lib/skills";
import { getPortfolioTools, PORTFOLIO_TOOL_NAMES } from "@/lib/tools";

describe("portfolio skill groups", () => {
  it("contains the five official domains and 22 unique skills", () => {
    const groups = getPortfolioSkillGroups(fallbackSkills);
    const names = groups.flatMap((group) => group.skills.map((skill) => skill.name));

    expect(groups).toHaveLength(5);
    expect(names).toHaveLength(22);
    expect(new Set(names).size).toBe(22);
  });

  it("keeps descriptions from matching Supabase skills", () => {
    const skills = fallbackSkills.map((skill, index) =>
      index === 0 ? { ...skill, description: "Description enregistrée." } : skill,
    );

    expect(getPortfolioSkillGroups(skills)[0]?.skills[0]?.description).toBe(
      "Description enregistrée.",
    );
  });

  it("does not include tools in competency groups", () => {
    const groups = getPortfolioSkillGroups(fallbackPortfolioSkills);
    const names = groups.flatMap((group) => group.skills.map((skill) => skill.name));

    expect(names).toHaveLength(22);
    expect(names).not.toContain("Adobe Illustrator");
  });

  it("treats categories other than Outils as competencies", () => {
    const skill = {
      id: "extra",
      name: "Compétence supplémentaire",
      category: "Autre catégorie",
      description: null,
      sort_order: 1,
      published: true,
    };
    const groups = getPortfolioSkillGroups([...fallbackSkills, skill]);

    expect(groups.find((group) => group.category === "Autre catégorie")?.skills[0]?.name).toBe(
      "Compétence supplémentaire",
    );
  });
});

describe("portfolio tools", () => {
  it("shows only tools categorized as Outils", () => {
    const tools = getPortfolioTools(fallbackPortfolioSkills);
    const names = tools.map((tool) => tool.name);

    expect(names).toHaveLength(14);
    expect(new Set(names).size).toBe(14);
    expect(names).toEqual(PORTFOLIO_TOOL_NAMES);
  });

  it("does not classify a skill as a tool from its name alone", () => {
    const tools = getPortfolioTools(fallbackSkills);

    expect(tools).toHaveLength(0);
  });
});
