import type { ReactElement } from "react";

export interface TemplateEntry {
  component: (props: Record<string, unknown>) => ReactElement;
  subject: string | ((data: Record<string, unknown>) => string);
  displayName?: string;
  previewData?: Record<string, unknown>;
  to?: string;
}

import { template as orderStatus } from "./order-status";

export const TEMPLATES: Record<string, TemplateEntry> = {
  "order-status": orderStatus,
};
