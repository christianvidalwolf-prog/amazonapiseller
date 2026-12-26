"use client";

import { Suspense } from "react";
import { PageFrame } from "@/components/customer-service/PageFrame";
import { SettingsPanel } from "@/components/customer-service/SettingsPanel";

export default function CustomerServiceSettingsPage() {
  return (
    <Suspense>
      <PageFrame title="Ajustes de atención al cliente" link={{ href: "/dashboard/customer-service", label: "Volver a los mensajes" }}>
        {(status, reload) => <SettingsPanel status={status} reload={reload} />}
      </PageFrame>
    </Suspense>
  );
}
