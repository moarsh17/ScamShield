import type { Metadata } from "next";
import "./lab.css";

export const metadata: Metadata = { title: "Lab · backend test bench", robots: { index: false } };

export default function LabLayout({ children }: { children: React.ReactNode }) {
  return <div className="lab">{children}</div>;
}
