import type { Metadata } from "next";
import "@ui-sdk/core/web.css";
import "./style.css";
export const metadata: Metadata = {
  title: "Agent Prompts Hub",
  description: "A home for prompts that do useful work.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
