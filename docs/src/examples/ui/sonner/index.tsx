"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

export default function SonnerDemo() {
  const [events, setEvents] = useState(0);

  function addEvent() {
    setEvents((count) => count + 1);
    toast("Event added", {
      description: "Added to the preview calendar.",
      action: {
        label: "Undo",
        onClick: () => setEvents((count) => count - 1),
      },
    });
  }

  return (
    <div className="grid justify-items-center gap-3">
      <Button onClick={addEvent}>Show Toast</Button>
      <output className="text-sm tabular-nums">Scheduled events: {events}</output>
    </div>
  );
}
