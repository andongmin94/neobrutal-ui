"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

export default function SonnerActionDemo() {
  const [archived, setArchived] = useState(false);

  function archive() {
    setArchived(true);
    toast("Draft archived", {
      id: "archive-draft",
      action: {
        label: "Undo",
        onClick: () => setArchived(false),
      },
    });
  }

  return (
    <div className="grid justify-items-center gap-3">
      <Button onClick={archive}>Archive draft</Button>
      <output className="text-sm">{archived ? "Draft archived" : "Draft available"}</output>
    </div>
  );
}
