import { BrokerArea } from "@/components/broker/broker-shell";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-meta";

export const metadata: Metadata = pageMetadata("/broker");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <BrokerArea>{children}</BrokerArea>;
}
