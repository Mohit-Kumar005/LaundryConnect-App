import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { downloadCsv } from "@/lib/csv";

interface Props {
  label: string;
  filename: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fn: any; // createServerFn result taking { data: { from?, to? } } and returning CSV text
}

/** Admin CSV download with an optional date range. Empty range exports everything. */
export function ExportCsvButton({ label, filename, fn }: Props) {
  const call = useServerFn(fn);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const run = useMutation({
    mutationFn: async () => {
      const csv = (await call({
        data: { from: from || undefined, to: to || undefined },
      })) as string;
      if (csv.trim().split("\n").length <= 1) throw new Error("No rows in this date range");
      return csv;
    },
    onSuccess: (csv) => {
      downloadCsv(filename, csv);
      toast.success(`${label} downloaded`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="space-y-1">
        <Label htmlFor={`${filename}-from`} className="text-xs">From</Label>
        <Input id={`${filename}-from`} type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-36" />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${filename}-to`} className="text-xs">To</Label>
        <Input id={`${filename}-to`} type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-36" />
      </div>
      <Button variant="outline" size="sm" onClick={() => run.mutate()} disabled={run.isPending}>
        <Download className="size-4" />
        {run.isPending ? "Preparing…" : `Export ${label}`}
      </Button>
    </div>
  );
}
