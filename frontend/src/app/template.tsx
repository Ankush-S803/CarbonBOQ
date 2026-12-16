/**
 * Re-mounted on every navigation. The fade + 8 px rise is a CSS animation so the
 * server HTML is fully visible without JavaScript; reduced motion collapses it to the
 * end state (globals.css).
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
