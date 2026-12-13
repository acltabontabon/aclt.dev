import { useBlock } from "@/terminal/context";

/**
 * The skill's name as the response's heading: an <h1> on the page the
 * skill owns, for search engines and screen readers. Each skill's own banner
 * is the visible title, so this one is visually hidden.
 */
export default function SkillHeading({ name }: { name: string }) {
  const { first } = useBlock();
  const Tag = first ? "h1" : "h2";
  return <Tag className="visually-hidden">{name}</Tag>;
}
