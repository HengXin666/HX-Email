import { Badge } from "@hx/ui/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hx/ui/ui/card";
import type React from "react";
import { IconBell } from "../../components/icons";
import type { MessagingPluginInfo } from "../../types";

/** 平台目录卡片: 可用 / 规划中, 说明与风险提示 */
export const PluginCatalog: React.FC<{ plugins: MessagingPluginInfo[] }> = ({ plugins }) => (
  <section aria-label="平台目录" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
    {plugins.map((plugin) => (
      <Card key={plugin.key} className="gap-3 py-4">
        <CardHeader className="px-4">
          <CardTitle className="flex items-center gap-2 text-sm">
            <IconBell size={16} className="text-brand" />
            {plugin.display_name}
          </CardTitle>
          <CardAction>
            <Badge variant="outline" dot={plugin.available ? "success" : "muted"}>
              {plugin.available ? "可用" : "规划中"}
            </Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-2 px-4">
          <CardDescription className="text-xs leading-relaxed">
            {plugin.description}
          </CardDescription>
          {plugin.capabilities.risk_notice && (
            <p className="text-xs leading-relaxed text-destructive">
              {plugin.capabilities.risk_notice}
            </p>
          )}
        </CardContent>
      </Card>
    ))}
  </section>
);
