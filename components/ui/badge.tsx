import * as React from "react";

import { cn } from "@/lib/utils";

export function Badge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-lime-500/50 bg-lime-400/10 px-2.5 py-0.5 text-xs font-semibold text-lime-300",
        className,
      )}
      {...props}
    />
  );
}
