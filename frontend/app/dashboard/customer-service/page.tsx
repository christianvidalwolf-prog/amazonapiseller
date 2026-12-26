"use client";

import { Inbox } from "@/components/customer-service/Inbox";
import { PageFrame } from "@/components/customer-service/PageFrame";

export default function CustomerServicePage() {
  return (
    <PageFrame title="Atención al cliente" link={{ href: "/dashboard/customer-service/ajustes", label: "Ajustes" }}>
      {(status, reload) => <Inbox status={status} reloadStatus={reload} />}
    </PageFrame>
  );
}
