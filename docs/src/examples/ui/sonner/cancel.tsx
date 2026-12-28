"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

export default function SonnerCancelDemo() {
  const [status, setStatus] = useState("No reminder scheduled");

  function schedule() {
    setStatus("Reminder scheduled");
    toast("Reminder scheduled", {
      id: "preview-reminder",
      cancel: {
        label: "Cancel",
        onClick: () => setStatus("Reminder canceled"),
      },
    });
  }

  return (
    <div className="grid justify-items-center gap-3">
      <Button onClick={schedule}>Schedule reminder</Button>
      <output className="text-sm">{status}</output>
    </div>
  );
}
