// Studio artwork from storybook/art/signatures, keyed by identity, never list order.
export function AgentSignature({ id, size = 36 }: { id: string; size?: number }) {
  const colors = ["accent", "green", "blue", "amber", "red"];
  let index = 0;
  for (const c of id) index = (index * 31 + c.charCodeAt(0)) % colors.length;
  const count = 10 + 2 * index;
  const offset = index % 2 === 1;
  return (
    <svg aria-hidden="true" viewBox="0 0 44 44" width={size} height={size}
      style={{ flexShrink: 0, color: `var(--studio-${colors[index]}, currentColor)` }}>
      <circle cx="22" cy="22" r="22" fill="currentColor" opacity=".09" />
      {Array.from({ length: count }, (_, i) => (
        <ellipse key={i} cx="22" cy={offset ? 17 : 22} rx={offset ? 10 : 15} ry={5 + index * .75}
          transform={`rotate(${i * (offset ? 360 : 180) / count} 22 22)`}
          fill="none" stroke="currentColor" opacity=".86" />
      ))}
    </svg>
  );
}
