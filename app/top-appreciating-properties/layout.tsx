import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-meta";

export const metadata: Metadata = pageMetadata("/top-appreciating-properties");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
