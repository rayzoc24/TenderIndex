import { loadDashboardData } from "@/lib/db";
import { DashboardClient } from "./components/DashboardClient";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const payload = loadDashboardData();
  return <DashboardClient payload={payload} />;
}
