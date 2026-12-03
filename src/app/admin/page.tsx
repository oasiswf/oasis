import type { Metadata } from "next";
import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { SectionHeading } from "@/components/ui/primitives";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <div className="container-oasis pt-8 sm:pt-12">
      <SectionHeading
        as="h1"
        eyebrow="Admin"
        title="Oasis operations"
        description="Editorial metadata, media, documents and contract attachment. Onchain state is read-only here."
      />
      <AdminDashboard />
    </div>
  );
}
