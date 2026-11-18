import { CrmWorkspace } from "@/components/crm-workspace";

export const metadata = {
  title: "CRM — FreightBrokerCMR",
  description: "Customers, contacts, pipeline, quotes and rate agreements for the active company.",
};

export default function CrmPage() {
  return <CrmWorkspace />;
}