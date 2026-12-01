import type { PortfolioTool } from "@/lib/tools";

export function ToolsGrid({ tools }: { tools: readonly PortfolioTool[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {tools.map(({ name, icon: Icon }) => (
        <li key={name} className="group flex min-w-0 flex-col items-center gap-3 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-xl bg-card text-accent transition-colors duration-200 group-hover:bg-secondary group-hover:text-foreground">
            <Icon aria-hidden="true" className="h-7 w-7" strokeWidth={1.6} />
          </span>
          <span className="max-w-32 text-xs leading-relaxed text-foreground sm:text-sm">{name}</span>
        </li>
      ))}
    </ul>
  );
}
