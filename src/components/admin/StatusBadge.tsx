import { Badge, type BadgeProps } from "@/components/ui/badge";

const VARIANTS: Record<string, BadgeProps["variant"]> = {
  active: "success",
  comped: "success",
  trialing: "info",
  past_due: "warning",
  canceled: "destructive",
};

export function StatusBadge({ status }: { status: string | null }) {
  return (
    <Badge variant={VARIANTS[status || ""] ?? "secondary"} className="capitalize">
      {(status || "none").replace(/_/g, " ")}
    </Badge>
  );
}
